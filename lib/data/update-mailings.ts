import "server-only";

import { createClient } from "@/lib/supabase/server";
import { mailingStatus, type EmpfaengerZeile } from "@/lib/updates/versand";
import type { MitarbeiterZeile } from "@/lib/updates/empfaenger";
import type { UpdateMailInhalt } from "@/lib/updates/mail";

/**
 * Datenzugriff der Update-Mails (Tabellen aus 20261206_update_mailings.sql). Läuft mit der Sitzung des Nutzers:
 * RLS lässt nur CEO/Admin lesen und schreiben, die Server Actions prüfen die Rolle zusätzlich vorher.
 */

export type MailingStatus = "laeuft" | "fertig" | "teilweise";

export type MailingZeile = {
  id: string;
  versionen: string[];
  betreff: string;
  text: string;
  inhalt: Partial<UpdateMailInhalt>;
  gesendetVon: string | null;
  gesendetVonName: string | null;
  erstelltAm: string;
  aktualisiertAm: string;
  status: MailingStatus;
  anzahlOk: number;
  anzahlFehler: number;
  versuch: number;
};

export type EmpfaengerAnzeige = EmpfaengerZeile & { name: string };

/** Nach dieser Zeit gilt ein „läuft“ als hängengeblieben (z. B. Funktion abgebrochen) und wird beim nächsten Versand abgeschlossen. */
export const SPERRE_MAX_MS = 15 * 60 * 1000;

/** Fehlt die Tabelle (Migration nicht gelaufen)? Postgres 42P01 bzw. PostgREST PGRST205. */
export function istTabelleFehlt(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

export class TabelleFehltFehler extends Error {
  constructor() {
    super("Die Tabellen für Update-Mails fehlen noch. Bitte zuerst die Migration 20261206_update_mailings.sql im Supabase SQL-Editor ausführen.");
  }
}

function fehler(e: { code?: string | null; message?: string | null }, was: string): Error {
  if (istTabelleFehlt(e)) return new TabelleFehltFehler();
  return new Error(`${was}: ${e.message ?? "unbekannter Fehler"}`);
}

type MailingRow = {
  id: string;
  versionen: string[] | null;
  betreff: string;
  text: string;
  inhalt: Partial<UpdateMailInhalt> | null;
  gesendet_von: string | null;
  erstellt_am: string;
  aktualisiert_am: string;
  status: MailingStatus;
  anzahl_ok: number;
  anzahl_fehler: number;
  versuch: number;
};

/** Alle Mitarbeiter (auch inaktive – sie zählen für die Regel „geteilte Adresse“ mit). Fehler werden geworfen, nie leer zurückgegeben. */
export async function ladeMitarbeiterFuerVersand(): Promise<MitarbeiterZeile[]> {
  const db = await createClient();
  const { data, error } = await db.from("employees").select("id, name, email, is_active").order("name");
  if (error) throw new Error(`Mitarbeiterliste konnte nicht geladen werden: ${error.message}`);
  return (data ?? []).map((r) => ({ id: String(r.id), name: String(r.name ?? ""), email: (r.email as string | null) ?? null, is_active: r.is_active as boolean | null }));
}

async function namenVon(ids: string[]): Promise<Map<string, string>> {
  const db = await createClient();
  const eindeutig = Array.from(new Set(ids.filter(Boolean)));
  if (!eindeutig.length) return new Map();
  const { data } = await db.from("employees").select("id, name").in("id", eindeutig);
  return new Map((data ?? []).map((r) => [String(r.id), String(r.name ?? "")]));
}

/** Verlauf, neueste zuerst. `tabelleFehlt` = Migration noch nicht gelaufen. */
export async function ladeVerlauf(limit = 50): Promise<{ mailings: MailingZeile[]; tabelleFehlt: boolean }> {
  const db = await createClient();
  const { data, error } = await db.from("update_mailings").select("*").order("erstellt_am", { ascending: false }).limit(limit);
  if (error) {
    if (istTabelleFehlt(error)) return { mailings: [], tabelleFehlt: true };
    throw fehler(error, "Verlauf konnte nicht geladen werden");
  }
  const rows = (data ?? []) as MailingRow[];
  const namen = await namenVon(rows.map((r) => r.gesendet_von ?? ""));
  return {
    tabelleFehlt: false,
    mailings: rows.map((r) => ({
      id: r.id,
      versionen: r.versionen ?? [],
      betreff: r.betreff,
      text: r.text,
      inhalt: r.inhalt ?? {},
      gesendetVon: r.gesendet_von,
      gesendetVonName: r.gesendet_von ? namen.get(r.gesendet_von) ?? null : null,
      erstelltAm: r.erstellt_am,
      aktualisiertAm: r.aktualisiert_am,
      status: r.status,
      anzahlOk: r.anzahl_ok,
      anzahlFehler: r.anzahl_fehler,
      versuch: r.versuch,
    })),
  };
}

export async function ladeMailing(id: string): Promise<MailingZeile | null> {
  const { mailings } = await ladeVerlauf(500);
  return mailings.find((m) => m.id === id) ?? null;
}

export async function ladeEmpfaenger(mailingId: string): Promise<EmpfaengerAnzeige[]> {
  const db = await createClient();
  const { data, error } = await db
    .from("update_mailing_empfaenger")
    .select("employee_id, email, status, resend_id, fehler, gesendet_am")
    .eq("mailing_id", mailingId);
  if (error) throw fehler(error, "Empfänger konnten nicht geladen werden");
  const namen = await namenVon((data ?? []).map((r) => String(r.employee_id)));
  return (data ?? [])
    .map((r) => ({
      employeeId: String(r.employee_id),
      name: namen.get(String(r.employee_id)) ?? "(gelöscht)",
      email: String(r.email),
      status: r.status as "ok" | "fehler",
      resendId: (r.resend_id as string | null) ?? null,
      fehler: (r.fehler as string | null) ?? null,
      gesendetAm: (r.gesendet_am as string | null) ?? null,
    }))
    .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, "de") : a.status === "fehler" ? -1 : 1));
}

/** Höchste bisher versendete Versionen (für die Vorbefüllung „seit dem letzten Versand“). */
export function versendeteVersionen(mailings: readonly MailingZeile[]): string[] {
  return mailings.filter((m) => m.anzahlOk > 0).flatMap((m) => m.versionen);
}

/** Schließt hängengebliebene Versände ab (Status aus den gespeicherten Empfängern). */
export async function loeseHaengendeSperren(jetzt = Date.now()): Promise<void> {
  const db = await createClient();
  const grenze = new Date(jetzt - SPERRE_MAX_MS).toISOString();
  const { data, error } = await db.from("update_mailings").select("id").eq("status", "laeuft").lt("aktualisiert_am", grenze);
  if (error) throw fehler(error, "Laufende Versände konnten nicht geprüft werden");
  for (const r of data ?? []) await schliesseMailing(String(r.id));
}

/**
 * Legt einen Versand im Status „läuft“ an. Die Datenbank lässt nur einen laufenden Versand zu (Unique-Index);
 * dieselbe ID ein zweites Mal (Doppelklick, Neuladen) wird erkannt.
 */
export async function legeMailingAn(m: { id: string; versionen: string[]; betreff: string; text: string; inhalt: UpdateMailInhalt; gesendetVon: string | null }): Promise<
  { ok: true } | { ok: false; error: string; schonVorhanden?: boolean }
> {
  const db = await createClient();
  const { error } = await db.from("update_mailings").insert({
    id: m.id,
    versionen: m.versionen,
    betreff: m.betreff,
    text: m.text,
    inhalt: m.inhalt,
    gesendet_von: m.gesendetVon,
    status: "laeuft",
  });
  if (!error) return { ok: true };
  if (istTabelleFehlt(error)) return { ok: false, error: new TabelleFehltFehler().message };
  if (error.code === "23505") {
    const { data } = await db.from("update_mailings").select("id").eq("id", m.id).maybeSingle();
    if (data) return { ok: false, error: "Dieser Versand wurde bereits gestartet. Bitte den Verlauf prüfen.", schonVorhanden: true };
    return { ok: false, error: "Es läuft bereits ein Versand. Bitte warten, bis er fertig ist." };
  }
  return { ok: false, error: `Versand konnte nicht angelegt werden: ${error.message}` };
}

/** Sperrt einen bestehenden Versand für „Erneut senden“ (Status „läuft“, Versuch + 1). */
export async function sperreFuerErneut(id: string): Promise<{ ok: true; versuch: number } | { ok: false; error: string }> {
  const db = await createClient();
  const { data: alt, error: e1 } = await db.from("update_mailings").select("status, versuch").eq("id", id).maybeSingle();
  if (e1) return { ok: false, error: fehler(e1, "Versand konnte nicht gelesen werden").message };
  if (!alt) return { ok: false, error: "Versand nicht gefunden." };
  if (alt.status === "laeuft") return { ok: false, error: "Dieser Versand läuft gerade." };
  const versuch = Number(alt.versuch ?? 1) + 1;
  const { data, error } = await db
    .from("update_mailings")
    .update({ status: "laeuft", versuch, aktualisiert_am: new Date().toISOString() })
    .eq("id", id)
    .neq("status", "laeuft")
    .select("id");
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Es läuft bereits ein Versand. Bitte warten, bis er fertig ist." };
    return { ok: false, error: `Versand konnte nicht gesperrt werden: ${error.message}` };
  }
  if (!data?.length) return { ok: false, error: "Dieser Versand läuft gerade." };
  return { ok: true, versuch };
}

/** Speichert Ergebnisse je Empfänger (Upsert auf mailing_id + employee_id; ein „ok“ wird nie mit „fehler“ überschrieben). */
export async function speichereEmpfaenger(mailingId: string, zeilen: readonly EmpfaengerZeile[]): Promise<void> {
  if (!zeilen.length) return;
  const db = await createClient();
  const { data: vorhanden, error: e1 } = await db.from("update_mailing_empfaenger").select("employee_id, status").eq("mailing_id", mailingId);
  if (e1) throw fehler(e1, "Empfänger konnten nicht gelesen werden");
  const schonOk = new Set((vorhanden ?? []).filter((r) => r.status === "ok").map((r) => String(r.employee_id)));
  const rows = zeilen
    .filter((z) => !(schonOk.has(z.employeeId) && z.status === "fehler"))
    .map((z) => ({ mailing_id: mailingId, employee_id: z.employeeId, email: z.email, status: z.status, resend_id: z.resendId, fehler: z.fehler, gesendet_am: z.gesendetAm }));
  const { error } = await db.from("update_mailing_empfaenger").upsert(rows, { onConflict: "mailing_id,employee_id" });
  if (error) throw fehler(error, "Ergebnisse konnten nicht gespeichert werden");
}

/** Zählt die Empfänger und beendet den Versand („fertig“ oder „teilweise“). */
export async function schliesseMailing(id: string): Promise<{ anzahlOk: number; anzahlFehler: number; status: "fertig" | "teilweise" }> {
  const db = await createClient();
  const { data, error } = await db.from("update_mailing_empfaenger").select("status").eq("mailing_id", id);
  if (error) throw fehler(error, "Empfänger konnten nicht gezählt werden");
  const anzahlOk = (data ?? []).filter((r) => r.status === "ok").length;
  const anzahlFehler = (data ?? []).filter((r) => r.status === "fehler").length;
  const status = mailingStatus(anzahlOk, anzahlFehler);
  const { error: e2 } = await db
    .from("update_mailings")
    .update({ status, anzahl_ok: anzahlOk, anzahl_fehler: anzahlFehler, aktualisiert_am: new Date().toISOString() })
    .eq("id", id);
  if (e2) throw fehler(e2, "Versand konnte nicht abgeschlossen werden");
  return { anzahlOk, anzahlFehler, status };
}

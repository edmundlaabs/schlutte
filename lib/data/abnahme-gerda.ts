import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appBasisUrl } from "@/lib/app-url";
import type { ProtokollDoc } from "@/lib/abnahme/types";
import { ladeBehebung } from "@/lib/data/abnahme-behebung";
import {
  ART_LABEL, baueHauptaufgabe, baueTeilaufgabe, erstelleVorschau, grundText, knopfText,
  type UebertragMitarbeiter, type UebertragProtokoll, type UebertragVorschau,
} from "@/lib/gerda/uebertragung";

/** Für den Dialog (Server → Client), ohne interne Felder. */
export type GerdaVorschauAnsicht = {
  blockiert: string | null;
  person: string | null;
  mitarbeiterName: string;
  knopf: string;
  bereits: number;
  neu: { id: string; text: string; art: string; frist: string }[];
  ausgelassen: { text: string; grund: string }[];
  /** Tabelle fehlt (Migration noch nicht eingespielt) → Knopf ausblenden. */
  nichtBereit?: boolean;
};

function protokollFuer(doc: ProtokollDoc): UebertragProtokoll {
  return {
    id: doc.id, status: doc.status, kommissionNr: doc.kommissionNr ?? "", kunde: doc.kunde ?? "", projekt: doc.projekt ?? "",
    titel: doc.titel ?? "", datum: doc.abgeschlossenAt ?? doc.beginnAt ?? null, mitarbeiterId: doc.mitarbeiterId, mitarbeiterName: doc.mitarbeiterName ?? "",
  };
}

async function ladeMitarbeiter(id: string | null): Promise<UebertragMitarbeiter> {
  if (!id) return null;
  const supabase = await createClient();
  const r = await supabase.from("employees").select("id, name, gerda_person").eq("id", id).maybeSingle();
  if (r.error) throw new Error(`Mitarbeiter: ${r.error.message}`);
  if (!r.data) return null;
  return { id: r.data.id as string, name: (r.data.name as string) ?? "", gerdaPerson: (r.data.gerda_person as string | null) ?? null };
}

async function ladeVerknuepft(protokollId: string): Promise<Set<string> | null> {
  const supabase = await createClient();
  const r = await supabase.from("abnahme_gerda_links").select("behebung_id").eq("protokoll_id", protokollId);
  if (r.error) {
    if (/abnahme_gerda_links/.test(r.error.message)) return null;
    throw new Error(`Gerda-Verknüpfung: ${r.error.message}`);
  }
  return new Set((r.data ?? []).map((x) => x.behebung_id as string));
}

async function berechne(doc: ProtokollDoc): Promise<{ vorschau: UebertragVorschau | null }> {
  const verknuepft = await ladeVerknuepft(doc.id);
  if (!verknuepft) return { vorschau: null };
  const punkte = doc.status === "abgeschlossen" ? await ladeBehebung(doc) : [];
  const mitarbeiter = await ladeMitarbeiter(doc.mitarbeiterId);
  return { vorschau: erstelleVorschau({ protokoll: protokollFuer(doc), punkte, verknuepft, mitarbeiter }) };
}

const punktText = (p: { raum: string; titel: string }) => [p.raum.trim(), p.titel.trim()].filter(Boolean).join(" – ");

export async function ladeGerdaVorschau(doc: ProtokollDoc): Promise<GerdaVorschauAnsicht> {
  const { vorschau: v } = await berechne(doc);
  if (!v) return { blockiert: "Noch nicht eingerichtet.", person: null, mitarbeiterName: "", knopf: "In Gerda übertragen", bereits: 0, neu: [], ausgelassen: [], nichtBereit: true };
  return {
    blockiert: v.blockiert,
    person: v.person,
    mitarbeiterName: v.mitarbeiterName,
    knopf: knopfText(v),
    bereits: v.bereitsUebertragen,
    neu: v.neu.map((p) => ({ id: p.id!, text: punktText(p), art: ART_LABEL[p.art], frist: p.frist })),
    ausgelassen: v.ausgelassen.map((a) => ({ text: punktText(a.punkt), grund: grundText(a.grund) })),
  };
}

/**
 * Überträgt die Mängelliste nach Gerda (Hauptaufgabe + Teilaufgaben bzw. nur neue Punkte an dieselbe Hauptaufgabe).
 * Schreibt mit der Service-Rolle über `abnahme_gerda_uebertragen()` (eine Transaktion, Sperre je Protokoll), weil die
 * Gerda-Tabellen per RLS nur mit Gerda-Zugriff beschreibbar sind. Der Aufrufer prüft vorher den Abnahme-Zugriff.
 */
export async function uebertrageInGerda(doc: ProtokollDoc, vonId: string | null, jetzt = new Date()): Promise<{ neu: number; person: string }> {
  const { vorschau: v } = await berechne(doc);
  if (!v) throw new Error("Die Übertragung nach Gerda ist noch nicht eingerichtet (Datenbank-Update fehlt).");
  if (v.blockiert) throw new Error(v.blockiert);
  const person = v.person!;
  const link = `${appBasisUrl()}/abnahme/protokoll/${encodeURIComponent(doc.id)}/behebung`;
  const haupt = baueHauptaufgabe(protokollFuer(doc), person, { id: crypto.randomUUID(), jetzt, behebungLink: link });
  const teile = v.neu.map((p) => baueTeilaufgabe(p, haupt, { id: crypto.randomUUID() }));
  const admin = createAdminClient();
  const r = await admin.rpc("abnahme_gerda_uebertragen", { p_protokoll: doc.id, p_von: vonId, p_haupt: haupt, p_teile: teile });
  if (r.error) throw new Error(`Gerda: ${r.error.message}`);
  const neu = Number((r.data as { neu?: number } | null)?.neu ?? 0);
  return { neu, person };
}

/**
 * Abnahme 1.17.0: Protokoll einem Mitarbeiter zuweisen + Benachrichtigung per E-Mail.
 * Kern ohne Next/Supabase (Abhängigkeiten werden übergeben), getestet in zuweisung.test.ts.
 * Die Server Actions in app/(app)/abnahme/actions.ts verdrahten ihn mit Datenbank und Resend.
 *
 * Reihenfolge: erst speichern (mitarbeiter_id/_name, rev + 1), dann Mail. Scheitert die Mail, bleibt die Zuweisung.
 * Jeder Ausgang wird in abnahme_zuweisungen festgehalten (gesendet / fehler / keine_mail / selbst).
 */
import type { MailInput, MailResult } from "../mail/send.ts";
import { baueZuweisungMail, bereinigeNotiz } from "./zuweisung-mail.ts";

export type MailStatus = "gesendet" | "fehler" | "keine_mail" | "selbst";

/** Mitarbeiter, wie die Zuweisung ihn sieht. `email` = gültige, nicht-technische Adresse oder null. */
export type ZielMitarbeiter = { id: string; name: string; email: string | null; abnahmeZugriff: boolean };

export type ProtokollKopf = {
  id: string;
  status: string;
  rev: number;
  kunde: string;
  projekt: string | null;
  kommissionNr: string | null;
  mitarbeiterId: string | null;
};

export type ZuweisungZeile = {
  protokoll_id: string;
  an_employee_id: string;
  an_email: string | null;
  von_employee_id: string | null;
  notiz: string | null;
  mail_status: MailStatus;
  fehler: string | null;
  umgeleitet_an: string | null;
  resend_id: string | null;
  erneut: boolean;
};

export type ZuweisungDeps = {
  ladeProtokoll(id: string): Promise<ProtokollKopf | null>;
  ladeMitarbeiter(id: string): Promise<ZielMitarbeiter | null>;
  /** Setzt mitarbeiter_id/_name und rev = rev + 1. Rückgabe: Fehlertext oder null. */
  speichereZuweisung(p: ProtokollKopf, m: ZielMitarbeiter): Promise<string | null>;
  /** Existiert abnahme_zuweisungen (Migration gelaufen)? */
  tabelleBereit(): Promise<boolean>;
  /** Letzte gespeicherte Notiz des Protokolls (für „erneut senden“). */
  letzteNotiz(protokollId: string): Promise<string | null>;
  /** Zeile in abnahme_zuweisungen. Rückgabe: Fehlertext oder null. */
  protokolliere(z: ZuweisungZeile): Promise<string | null>;
  sende(m: MailInput): Promise<MailResult>;
  /** MAIL_FROM_UPDATES oder null. */
  absender: string | null;
  /** RESEND_API_KEY gesetzt? */
  resendKonfiguriert: boolean;
  /** Die Person, die zuweist. */
  von: { id: string | null; name: string | null; email: string | null };
  link(protokollId: string): string;
  basisUrl: string;
  /** Fehler protokollieren (Standard: console.error). */
  log?: (msg: string, extra?: unknown) => void;
};

export type ZuweisungErgebnis = {
  name: string;
  mailStatus: MailStatus;
  /** Nachricht für die Oberfläche. */
  meldung: string;
  /** ok = alles wie gewollt; hinweis = gespeichert, aber keine Mail; fehler = gespeichert, Mail gescheitert. */
  art: "ok" | "hinweis" | "fehler";
};

export type Ergebnis<T> = { ok: true; data: T } | { ok: false; error: string };

export const MELDUNG = {
  abgeschlossen: "Abgeschlossene Protokolle lassen sich nicht mehr ändern. Nachtrag nutzen.",
  selbst: "Gespeichert. Du hast dich selbst zugewiesen, es geht keine Mail raus.",
  keineEmail: "Gespeichert, keine Mail – keine E-Mail hinterlegt.",
  keinZugriff: (name: string) => `Gespeichert, keine Mail: ${name} hat keinen Zugriff auf Abnahme – Link funktioniert für ihn nicht.`,
  nichtKonfiguriert: "Gespeichert, Mail nicht verschickt: nicht konfiguriert.",
  ohneTabelle: "Gespeichert, Mail nicht verschickt: Datenbank ist noch nicht vorbereitet (Migration 20261208_abnahme_zuweisung.sql).",
  gesendet: (name: string, umgeleitet?: string) => (umgeleitet ? `Gespeichert, Mail an ${name} verschickt (Test: umgeleitet an ${umgeleitet}).` : `Gespeichert, Mail an ${name} verschickt.`),
  mailFehler: (fehler: string) => `Gespeichert, Mail fehlgeschlagen: ${fehler}`,
} as const;

/** Was mit der Mail passiert – ohne zu senden. */
export function mailEntscheidung(
  an: ZielMitarbeiter,
  vonId: string | null,
  konfig: { absender: string | null; resendKonfiguriert: boolean }
): { status: "selbst" | "keine_mail" | "nicht_konfiguriert" | "senden"; grund: string | null } {
  if (vonId && an.id === vonId) return { status: "selbst", grund: null };
  if (!an.email) return { status: "keine_mail", grund: "keine E-Mail hinterlegt" };
  if (!an.abnahmeZugriff) return { status: "keine_mail", grund: "kein Zugriff auf Abnahme" };
  if (!konfig.absender || !konfig.resendKonfiguriert) return { status: "nicht_konfiguriert", grund: "nicht konfiguriert" };
  return { status: "senden", grund: null };
}

async function benachrichtige(
  p: ProtokollKopf,
  an: ZielMitarbeiter,
  notiz: string | null,
  erneut: boolean,
  d: ZuweisungDeps
): Promise<ZuweisungErgebnis> {
  const log = d.log ?? ((m: string, x?: unknown) => console.error(m, x));
  const basis = { protokoll_id: p.id, an_employee_id: an.id, an_email: an.email, von_employee_id: d.von.id, notiz, erneut };
  const zeile = (z: Pick<ZuweisungZeile, "mail_status" | "fehler" | "umgeleitet_an" | "resend_id">) => ({ ...basis, ...z });
  const leer = { umgeleitet_an: null, resend_id: null };

  const tabelle = await d.tabelleBereit();
  const e = mailEntscheidung(an, d.von.id, { absender: d.absender, resendKonfiguriert: d.resendKonfiguriert });
  const merke = async (z: ZuweisungZeile) => {
    if (!tabelle) return;
    const f = await d.protokolliere(z);
    if (f) log("Abnahme-Zuweisung: Protokollzeile nicht gespeichert", { protokoll: p.id, fehler: f });
  };

  if (e.status === "selbst") {
    await merke(zeile({ mail_status: "selbst", fehler: null, ...leer }));
    return { name: an.name, mailStatus: "selbst", meldung: MELDUNG.selbst, art: "ok" };
  }
  if (e.status === "keine_mail") {
    await merke(zeile({ mail_status: "keine_mail", fehler: e.grund, ...leer }));
    const meldung = an.email ? MELDUNG.keinZugriff(an.name) : MELDUNG.keineEmail;
    return { name: an.name, mailStatus: "keine_mail", meldung, art: "hinweis" };
  }
  if (!tabelle) {
    log("Abnahme-Zuweisung: Tabelle abnahme_zuweisungen fehlt, keine Mail", { protokoll: p.id });
    return { name: an.name, mailStatus: "fehler", meldung: MELDUNG.ohneTabelle, art: "fehler" };
  }
  if (e.status === "nicht_konfiguriert") {
    log("Abnahme-Zuweisung: Mail nicht konfiguriert (MAIL_FROM_UPDATES / RESEND_API_KEY)", { protokoll: p.id });
    await merke(zeile({ mail_status: "fehler", fehler: "nicht konfiguriert", ...leer }));
    return { name: an.name, mailStatus: "fehler", meldung: MELDUNG.nichtKonfiguriert, art: "fehler" };
  }

  const mail = baueZuweisungMail({
    kunde: p.kunde, projekt: p.projekt, kommission: p.kommissionNr, notiz,
    empfaengerName: an.name, vonName: d.von.name, link: d.link(p.id), basisUrl: d.basisUrl, mitAntwort: Boolean(d.von.email),
  });
  const r = await d.sende({
    to: an.email!, subject: mail.subject, text: mail.text, html: mail.html, from: d.absender!,
    ...(d.von.email ? { replyTo: d.von.email } : {}),
  });
  if (!r.ok) {
    log("Abnahme-Zuweisung: Mail fehlgeschlagen", { protokoll: p.id, an: an.id, fehler: r.error });
    await merke(zeile({ mail_status: "fehler", fehler: r.error, ...leer }));
    const meldung = r.nichtKonfiguriert ? MELDUNG.nichtKonfiguriert : MELDUNG.mailFehler(r.error);
    return { name: an.name, mailStatus: "fehler", meldung, art: "fehler" };
  }
  await merke(zeile({ mail_status: "gesendet", fehler: null, umgeleitet_an: r.umgeleitetAn ?? null, resend_id: r.id }));
  return { name: an.name, mailStatus: "gesendet", meldung: MELDUNG.gesendet(an.name, r.umgeleitetAn), art: "ok" };
}

/** Zuweisen: speichern, dann (wenn sinnvoll) benachrichtigen. Der bisherige Mitarbeiter wird nicht informiert. */
export async function weiseZu(args: { protokollId: string; employeeId: string; notiz?: string | null }, d: ZuweisungDeps): Promise<Ergebnis<ZuweisungErgebnis>> {
  const an = await d.ladeMitarbeiter(args.employeeId);
  if (!an) return { ok: false, error: "Mitarbeiter nicht gefunden." };
  const p = await d.ladeProtokoll(args.protokollId);
  if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
  if (p.status === "abgeschlossen") return { ok: false, error: MELDUNG.abgeschlossen };
  const notiz = bereinigeNotiz(args.notiz);
  const f = await d.speichereZuweisung(p, an);
  if (f) return { ok: false, error: f };
  return { ok: true, data: await benachrichtige(p, an, notiz, false, d) };
}

/** „Benachrichtigung erneut senden“: aktueller Mitarbeiter, zuletzt gespeicherte Notiz. Ändert die Zuweisung nicht. */
export async function sendeErneut(protokollId: string, d: ZuweisungDeps): Promise<Ergebnis<ZuweisungErgebnis>> {
  const p = await d.ladeProtokoll(protokollId);
  if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
  if (p.status === "abgeschlossen") return { ok: false, error: MELDUNG.abgeschlossen };
  if (!p.mitarbeiterId) return { ok: false, error: "Diesem Protokoll ist noch niemand zugewiesen." };
  if (d.von.id && p.mitarbeiterId === d.von.id) return { ok: false, error: "Du bist selbst zugewiesen – es gibt niemanden zu benachrichtigen." };
  const an = await d.ladeMitarbeiter(p.mitarbeiterId);
  if (!an) return { ok: false, error: "Der zugewiesene Mitarbeiter ist nicht mehr aktiv." };
  const notiz = bereinigeNotiz(await d.letzteNotiz(p.id));
  return { ok: true, data: await benachrichtige(p, an, notiz, true, d) };
}

/** Anzeige auf der Detailseite: letzte Zuweisung (von/am) und Status der letzten Benachrichtigung. */
export type ZuweisungAnzeige = {
  vonName: string | null;
  am: string | null;
  mailStatus: MailStatus | null;
  mailAm: string | null;
  fehler: string | null;
  umgeleitetAn: string | null;
};

export function zuweisungAnzeige(
  zeilen: readonly { von_employee_id: string | null; mail_status: MailStatus; fehler: string | null; umgeleitet_an: string | null; erneut: boolean; created_at: string }[],
  namen: ReadonlyMap<string, string>
): ZuweisungAnzeige | null {
  if (!zeilen.length) return null;
  const sortiert = [...zeilen].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const letzte = sortiert[0];
  const zuweisung = sortiert.find((z) => !z.erneut) ?? null;
  return {
    vonName: zuweisung?.von_employee_id ? namen.get(zuweisung.von_employee_id) ?? null : null,
    am: zuweisung?.created_at ?? null,
    mailStatus: letzte.mail_status,
    mailAm: letzte.created_at,
    fehler: letzte.fehler,
    umgeleitetAn: letzte.umgeleitet_an,
  };
}

/** Text des Mail-Status für die Detailseite. */
export function mailStatusText(a: Pick<ZuweisungAnzeige, "mailStatus" | "fehler" | "umgeleitetAn">): string | null {
  switch (a.mailStatus) {
    case "gesendet": return a.umgeleitetAn ? `Benachrichtigung gesendet (Test: umgeleitet an ${a.umgeleitetAn})` : "Benachrichtigung gesendet";
    case "fehler": return `Benachrichtigung: Fehler${a.fehler ? ` – ${a.fehler}` : ""}`;
    case "keine_mail": return `Keine Mail${a.fehler ? ` – ${a.fehler}` : ""}`;
    case "selbst": return "Keine Mail (selbst zugewiesen)";
    default: return null;
  }
}

/** Datum TT.MM.JJJJ in Europe/Berlin (Vercel läuft in UTC). */
export function datumBerlin(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
}

/**
 * Mitarbeiter, den der Sync schreibt (app/api/abnahme/sync): der des Gerätestands; fehlt er dort, bleibt der auf dem
 * Server (samt Name); erst wenn beide fehlen, der Anmeldende (Verhalten bis 1.16.0).
 */
export function mitarbeiterFuerSync(
  doc: { mitarbeiterId?: string | null; mitarbeiterName: string },
  server: { mitarbeiter_id?: string | null; mitarbeiter_name?: string | null } | null,
  angemeldet: string | null
): { mitarbeiterId: string | null; mitarbeiterName: string } {
  if (doc.mitarbeiterId) return { mitarbeiterId: doc.mitarbeiterId, mitarbeiterName: doc.mitarbeiterName };
  if (server?.mitarbeiter_id) return { mitarbeiterId: server.mitarbeiter_id, mitarbeiterName: server.mitarbeiter_name ?? doc.mitarbeiterName };
  return { mitarbeiterId: angemeldet, mitarbeiterName: doc.mitarbeiterName };
}

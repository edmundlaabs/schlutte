/**
 * Versandkern der Gerda-Wochen-Mail (1.27.0): stündlicher Lauf, „Jetzt senden“, „Erneut senden“.
 * Ohne Next/Supabase – Datenbank und Mailversand kommen als Abhängigkeiten (lib/data/gerda-mail.ts verdrahtet sie).
 * Getestet in versand.test.ts.
 *
 * Doppelversand-Schutz: Beim geplanten Versand wird zuerst eine Zeile (employee_id, slot, 'plan') reserviert (Unique in
 * der Datenbank); wer sie nicht bekommt, sendet nicht. Zusätzlich geht der Idempotency-Key `gerda/<Mitarbeiter>/<Slot>`
 * an Resend.
 */
import { isSyntheticLoginEmail } from "../auth/login-email.ts";
import { istEmail, type MailResult } from "../mail/send.ts";
import { berlinerDatum } from "./uebertragung.ts";
import { baueUebersicht, baueWochenMail, type GerdaAufgabe } from "./wochenmail.ts";
import { istFaellig, kalenderwoche, type GerdaMailEinstellung } from "./zeitplan.ts";

import type { Ausloeser, VersandStatus } from "./status.ts";
export type { Ausloeser, VersandStatus } from "./status.ts";

export type WochenEmpfaenger = {
  employeeId: string;
  name: string;
  email: string | null;
  aktiv: boolean;
  gerdaPerson: string | null;
  gerdaZugriff: boolean;
  einstellung: GerdaMailEinstellung;
};

export type VersandZeile = {
  employee_id: string;
  email: string | null;
  slot: string;
  ausloeser: Ausloeser;
  ausgeloest_von: string | null;
  erneut_von?: string | null;
  betreff: string | null;
  text: string | null;
  html: string | null;
  anzahl_aufgaben: number;
  status: VersandStatus;
  fehler?: string | null;
};

export type VersandPatch = Partial<Pick<VersandZeile, "status" | "betreff" | "text" | "html" | "anzahl_aufgaben" | "email">> & {
  fehler?: string | null;
  resend_id?: string | null;
  umgeleitet_an?: string | null;
};

export type VersandDeps = {
  ladeAufgaben: (person: string) => Promise<GerdaAufgabe[]>;
  /** Legt die Zeile an; null = schon vorhanden (Unique bei 'plan') → nicht senden. */
  reserviere: (z: VersandZeile) => Promise<{ id: string } | null>;
  aktualisiere: (id: string, patch: VersandPatch) => Promise<void>;
  sende: (m: { to: string; subject: string; text: string; html: string; from: string; idempotencyKey: string }) => Promise<MailResult>;
  /** MAIL_FROM_UPDATES (kein Rückfall) und ob RESEND_API_KEY gesetzt ist. */
  absender: string | null;
  resendKonfiguriert: boolean;
  basisUrl: string;
};

/** Vorname wie in den Update-Mails: alles vor dem letzten Leerzeichen. */
export function vornameVon(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  const i = n.lastIndexOf(" ");
  return i < 0 ? n : n.slice(0, i);
}

/** Gültige, echte Adresse (keine technische Login-Adresse) oder null. */
export function mailAdresse(email: string | null | undefined): string | null {
  const e = (email ?? "").trim();
  return e && istEmail(e) && !isSyntheticLoginEmail(e) ? e : null;
}

/** Kommt der Mitarbeiter grundsätzlich für die Wochen-Mail in Frage? (aktiv, Gerda-Person, Gerda-Zugriff) */
export function kommtInFrage(e: Pick<WochenEmpfaenger, "aktiv" | "gerdaPerson" | "gerdaZugriff">): boolean {
  return e.aktiv && Boolean(e.gerdaPerson) && e.gerdaZugriff;
}

export function planKey(employeeId: string, slot: Date): string {
  return `gerda/${employeeId}/${slot.toISOString()}`;
}

/**
 * Verschickt die Wochen-Mail an einen Mitarbeiter (aktueller Stand der Gerda). Gibt den Endstatus zurück, oder null,
 * wenn der Slot schon von einem anderen Lauf belegt war.
 */
export async function versendeAn(
  e: WochenEmpfaenger,
  args: { ausloeser: "plan" | "manuell"; slot: Date; jetzt: Date; vonId: string | null; deps: VersandDeps }
): Promise<{ id: string; status: VersandStatus } | null> {
  const { deps } = args;
  const email = mailAdresse(e.email);
  const res = await deps.reserviere({
    employee_id: e.employeeId, email, slot: args.slot.toISOString(), ausloeser: args.ausloeser, ausgeloest_von: args.vonId,
    betreff: null, text: null, html: null, anzahl_aufgaben: 0, status: "laeuft",
  });
  if (!res) return null;
  const fertig = async (status: VersandStatus, patch: VersandPatch = {}) => {
    await deps.aktualisiere(res.id, { ...patch, status });
    return { id: res.id, status };
  };
  try {
    if (!e.gerdaPerson) return fertig("fehler", { fehler: "Keiner Gerda-Person zugeordnet." });
    const aufgaben = await deps.ladeAufgaben(e.gerdaPerson);
    const u = baueUebersicht(aufgaben, berlinerDatum(args.jetzt));
    const mail = baueWochenMail(u, { vorname: vornameVon(e.name), basisUrl: deps.basisUrl, kw: kalenderwoche(args.jetzt) });
    const inhalt = { betreff: mail.subject, text: mail.text, html: mail.html, anzahl_aufgaben: mail.anzahl };
    if (mail.anzahl === 0) return fertig("leer", { ...inhalt, fehler: "Keine offenen Aufgaben – nicht gesendet." });
    if (!email) return fertig("keine_mail", { ...inhalt, fehler: "Keine E-Mail-Adresse hinterlegt." });
    if (!deps.absender || !deps.resendKonfiguriert)
      return fertig("nicht_konfiguriert", { ...inhalt, fehler: "Mailversand nicht konfiguriert (MAIL_FROM_UPDATES / RESEND_API_KEY)." });
    const key = args.ausloeser === "plan" ? planKey(e.employeeId, args.slot) : `gerda/manuell/${res.id}`;
    const r = await deps.sende({ to: email, subject: mail.subject, text: mail.text, html: mail.html, from: deps.absender, idempotencyKey: key });
    if (r.ok) return fertig("gesendet", { ...inhalt, resend_id: r.id, umgeleitet_an: r.umgeleitetAn ?? null, fehler: null });
    return fertig(r.nichtKonfiguriert ? "nicht_konfiguriert" : "fehler", { ...inhalt, fehler: r.error });
  } catch (err) {
    return fertig("fehler", { fehler: err instanceof Error ? err.message : "Unbekannter Fehler." });
  }
}

/** „Erneut senden“: gleicher Inhalt wie die gespeicherte Zeile, an die aktuelle Adresse des Mitarbeiters. */
export async function sendeErneut(
  alt: { id: string; employee_id: string | null; betreff: string | null; text: string | null; html: string | null; anzahl_aufgaben: number },
  aktuell: { email: string | null },
  args: { jetzt: Date; vonId: string | null; deps: VersandDeps }
): Promise<{ id: string; status: VersandStatus }> {
  const { deps } = args;
  if (!alt.employee_id) throw new Error("Der Mitarbeiter dieser Mail existiert nicht mehr.");
  if (!alt.betreff || !alt.text || !alt.html) throw new Error("Diese Zeile hat keinen gespeicherten Inhalt.");
  const email = mailAdresse(aktuell.email);
  const res = await deps.reserviere({
    employee_id: alt.employee_id, email, slot: args.jetzt.toISOString(), ausloeser: "erneut", ausgeloest_von: args.vonId, erneut_von: alt.id,
    betreff: alt.betreff, text: alt.text, html: alt.html, anzahl_aufgaben: alt.anzahl_aufgaben, status: "laeuft",
  });
  if (!res) throw new Error("Konnte den Versand nicht anlegen.");
  const fertig = async (status: VersandStatus, patch: VersandPatch = {}) => {
    await deps.aktualisiere(res.id, { ...patch, status });
    return { id: res.id, status };
  };
  if (!email) return fertig("keine_mail", { fehler: "Keine E-Mail-Adresse hinterlegt." });
  if (!deps.absender || !deps.resendKonfiguriert) return fertig("nicht_konfiguriert", { fehler: "Mailversand nicht konfiguriert (MAIL_FROM_UPDATES / RESEND_API_KEY)." });
  const r = await deps.sende({ to: email, subject: alt.betreff, text: alt.text, html: alt.html, from: deps.absender, idempotencyKey: `gerda/erneut/${res.id}` });
  if (r.ok) return fertig("gesendet", { resend_id: r.id, umgeleitet_an: r.umgeleitetAn ?? null, fehler: null });
  return fertig(r.nichtKonfiguriert ? "nicht_konfiguriert" : "fehler", { fehler: r.error });
}

/** Wer ist in diesem Slot dran? (in Frage kommend + Einstellung passt) */
export function faelligIm(empfaenger: readonly WochenEmpfaenger[], slot: Date): WochenEmpfaenger[] {
  return empfaenger.filter((e) => kommtInFrage(e) && istFaellig(e.einstellung, slot));
}

/** Stündlicher Lauf: verschickt an alle Fälligen; Ergebnis je Status gezählt. */
export async function fuehreLaufAus(
  empfaenger: readonly WochenEmpfaenger[],
  args: { slot: Date; jetzt: Date; deps: VersandDeps }
): Promise<{ faellig: number; ergebnisse: { employeeId: string; status: VersandStatus | "schon_erledigt" }[] }> {
  const faellig = faelligIm(empfaenger, args.slot);
  const ergebnisse: { employeeId: string; status: VersandStatus | "schon_erledigt" }[] = [];
  for (const e of faellig) {
    const r = await versendeAn(e, { ausloeser: "plan", slot: args.slot, jetzt: args.jetzt, vonId: null, deps: args.deps });
    ergebnisse.push({ employeeId: e.employeeId, status: r ? r.status : "schon_erledigt" });
  }
  return { faellig: faellig.length, ergebnisse };
}

export { STATUS_TEXT, AUSLOESER_TEXT, istFehlerStatus } from "./status.ts";

"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { absenderUpdates, istEmail, sendeMail, sendeMailBatch } from "@/lib/mail/send";
import { STANDARD_BASIS_URL } from "@/lib/abnahme/public-token";
import { ANTWORT_STANDARD } from "@/lib/abnahme/mail-text";
import { CHANGELOG } from "@/lib/changelog";
import { teileName } from "@/lib/mitarbeiter-name";
import { ermittleEmpfaenger } from "@/lib/updates/empfaenger";
import { baueUpdateMail, inhaltAlsText, pruefeInhalt, type UpdateMailInhalt } from "@/lib/updates/mail";
import { darfUpdatesSenden, NUR_ADMIN, nurFehlgeschlagene, versendeUpdate } from "@/lib/updates/versand";
import {
  ladeEmpfaenger,
  ladeMailing,
  ladeMitarbeiterFuerVersand,
  legeMailingAn,
  loeseHaengendeSperren,
  schliesseMailing,
  speichereEmpfaenger,
  sperreFuerErneut,
  type EmpfaengerAnzeige,
} from "@/lib/data/update-mailings";

/**
 * Server Actions der Update-Mails. Jede Action prüft zuerst die Rolle (CEO/Admin) – dem Client wird nie vertraut;
 * zusätzlich lässt RLS nur CEO/Admin an die Tabellen. Empfänger berechnet immer der Server neu; der Client schickt
 * nur, wen er abgewählt hat (Auswahl wird mit der Serverliste geschnitten).
 */

export type ActionErgebnis = { ok: true; meldung: string } | { ok: false; error: string };

const basisUrl = () => process.env.NEXT_PUBLIC_PUBLIC_BASE_URL?.trim() || STANDARD_BASIS_URL;

async function absender() {
  const ctx = await getCurrentUserContext();
  if (!ctx || !darfUpdatesSenden(ctx.role)) throw new Error(NUR_ADMIN);
  const eigene = (ctx.employee?.email ?? ctx.email ?? "").trim();
  const email = eigene && istEmail(eigene) && !isSyntheticLoginEmail(eigene) ? eigene : null;
  return { ctx, email, replyTo: email ?? ANTWORT_STANDARD, name: ctx.employee?.name?.trim() || "Grabner Design" };
}

function konfigFehler(): string | null {
  if (!process.env.RESEND_API_KEY) return "Mailversand ist nicht konfiguriert: RESEND_API_KEY fehlt.";
  if (!absenderUpdates()) return "Es wird nichts gesendet: Die Umgebungsvariable MAIL_FROM_UPDATES (z. B. „Schlutte <schlutte@grabner.design>“) fehlt in Vercel.";
  return null;
}

function bereinige(i: UpdateMailInhalt, absenderName: string): UpdateMailInhalt {
  return {
    betreff: String(i.betreff ?? "").trim().slice(0, 200),
    einleitung: String(i.einleitung ?? "").trim().slice(0, 1000),
    punkte: (Array.isArray(i.punkte) ? i.punkte : []).map((p) => String(p).trim()).filter(Boolean).slice(0, 60),
    absenderName,
  };
}

const bekannteVersionen = new Set(CHANGELOG.map((e) => e.version));

/** Testmail nur an die eigene Adresse, Betreff mit [TEST]. */
export async function testmailAction(entwurf: UpdateMailInhalt): Promise<ActionErgebnis> {
  try {
    const a = await absender();
    const k = konfigFehler();
    if (k) return { ok: false, error: k };
    if (!a.email) return { ok: false, error: "Für dich ist keine eigene E-Mail-Adresse hinterlegt. Bitte unter Admin › Mitarbeiter eintragen." };
    const inhalt = bereinige(entwurf, a.name);
    const pruef = pruefeInhalt(inhalt);
    if (pruef) return { ok: false, error: pruef };
    const vorname = teileName(a.ctx.employee?.name).vorname || null;
    const m = baueUpdateMail(inhalt, { vorname, basisUrl: basisUrl(), test: true });
    const r = await sendeMail({ to: a.email, subject: m.subject, text: m.text, html: m.html, replyTo: a.replyTo, from: absenderUpdates()! });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, meldung: r.umgeleitetAn ? `Testmail gesendet (umgeleitet an ${r.umgeleitetAn}).` : `Testmail an ${a.email} gesendet.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Testmail fehlgeschlagen." };
  }
}

/**
 * Versand an alle. `mailingId` erzeugt der Dialog beim Öffnen (eine ID je Bestätigung): Doppelklick und Neuladen landen
 * auf derselben ID und werden von der Datenbank abgewiesen; die Resend-Idempotency-Keys hängen ebenfalls daran.
 */
export async function sendeAnAlleAction(args: { mailingId: string; versionen: string[]; entwurf: UpdateMailInhalt; abgewaehlt: string[] }): Promise<ActionErgebnis> {
  try {
    const a = await absender();
    const k = konfigFehler();
    if (k) return { ok: false, error: k };
    if (!/^[0-9a-f-]{36}$/i.test(args.mailingId)) return { ok: false, error: "Ungültige Versand-ID." };
    const inhalt = bereinige(args.entwurf, a.name);
    const pruef = pruefeInhalt(inhalt);
    if (pruef) return { ok: false, error: pruef };
    const versionen = (args.versionen ?? []).filter((v) => bekannteVersionen.has(v));

    const { empfaenger: alle } = ermittleEmpfaenger(await ladeMitarbeiterFuerVersand());
    const ab = new Set(args.abgewaehlt ?? []);
    const empfaenger = alle.filter((e) => !ab.has(e.employeeId));
    if (!empfaenger.length) return { ok: false, error: "Keine Empfänger ausgewählt." };

    await loeseHaengendeSperren();
    const angelegt = await legeMailingAn({ id: args.mailingId, versionen, betreff: inhalt.betreff, text: inhaltAlsText(inhalt), inhalt, gesendetVon: a.ctx.employee?.id ?? null });
    if (!angelegt.ok) return { ok: false, error: angelegt.error };

    return await fuehreAus(args.mailingId, 1, empfaenger, inhalt, a, new Set());
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Versand fehlgeschlagen." };
  }
}

/** „Erneut senden an Fehlgeschlagene“: nur Empfänger mit Status „fehler“, nie bereits Belieferte. */
export async function erneutSendenAction(mailingId: string): Promise<ActionErgebnis> {
  try {
    const a = await absender();
    const k = konfigFehler();
    if (k) return { ok: false, error: k };
    const mailing = await ladeMailing(mailingId);
    if (!mailing) return { ok: false, error: "Versand nicht gefunden." };
    const bisher = await ladeEmpfaenger(mailingId);
    const offen = new Set(nurFehlgeschlagene(bisher));
    if (!offen.size) return { ok: false, error: "Es gibt keine fehlgeschlagenen Empfänger." };
    const bereitsOk = new Set(bisher.filter((z) => z.status === "ok").map((z) => z.employeeId));

    // Aktuelle Adresse und Regeln gelten weiter (z. B. inzwischen geteilt oder inaktiv → bleibt „fehler“ mit Grund).
    const { empfaenger: gueltig, ausgeschlossen } = ermittleEmpfaenger(await ladeMitarbeiterFuerVersand());
    const empfaenger = gueltig.filter((e) => offen.has(e.employeeId));
    const nichtMehr = bisher
      .filter((z) => offen.has(z.employeeId) && !empfaenger.some((e) => e.employeeId === z.employeeId))
      .map((z) => ({
        employeeId: z.employeeId,
        email: z.email,
        status: "fehler" as const,
        resendId: null,
        fehler: `Nicht erneut gesendet: ${ausgeschlossen.find((x) => x.employeeId === z.employeeId)?.grund ?? "nicht mehr aktiv"}`,
        gesendetAm: null,
      }));

    await loeseHaengendeSperren();
    const sperre = await sperreFuerErneut(mailingId);
    if (!sperre.ok) return { ok: false, error: sperre.error };
    const inhalt: UpdateMailInhalt = {
      betreff: mailing.betreff,
      einleitung: String(mailing.inhalt.einleitung ?? ""),
      punkte: Array.isArray(mailing.inhalt.punkte) ? mailing.inhalt.punkte.map(String) : [],
      absenderName: String(mailing.inhalt.absenderName ?? a.name),
    };
    if (nichtMehr.length) await speichereEmpfaenger(mailingId, nichtMehr);
    return await fuehreAus(mailingId, sperre.versuch, empfaenger, inhalt, a, bereitsOk);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erneut senden fehlgeschlagen." };
  }
}

async function fuehreAus(
  mailingId: string,
  versuch: number,
  empfaenger: Parameters<typeof versendeUpdate>[0]["empfaenger"],
  inhalt: UpdateMailInhalt,
  a: Awaited<ReturnType<typeof absender>>,
  bereitsOk: Set<string>
): Promise<ActionErgebnis> {
  const from = absenderUpdates()!;
  const basis = basisUrl();
  try {
    const zeilen = await versendeUpdate({
      rolle: a.ctx.role,
      mailingId,
      versuch,
      empfaenger,
      bereitsOk,
      baueMail: (e) => {
        const m = baueUpdateMail(inhalt, { vorname: e.vorname, basisUrl: basis });
        return { to: e.email, subject: m.subject, text: m.text, html: m.html, replyTo: a.replyTo };
      },
      sende: (mails, idempotencyKey) => sendeMailBatch(mails, { from, idempotencyKey }),
    });
    await speichereEmpfaenger(mailingId, zeilen);
  } finally {
    // Auch bei einem Fehler die Sperre lösen; der Status ergibt sich aus den gespeicherten Empfängern.
    await schliesseMailing(mailingId).catch((e) => console.error("Update-Mail: Abschluss fehlgeschlagen", e));
  }
  revalidatePath("/admin/updates");
  const stand = await ladeEmpfaenger(mailingId);
  const ok = stand.filter((z) => z.status === "ok").length;
  const fehler = stand.filter((z) => z.status === "fehler").length;
  return fehler
    ? { ok: true, meldung: `${ok} Mails gesendet, ${fehler} fehlgeschlagen. Details im Verlauf.` }
    : { ok: true, meldung: `${ok} Mails gesendet.` };
}

/** Empfänger eines Versands für den Verlauf. */
export async function empfaengerAction(mailingId: string): Promise<{ ok: true; zeilen: EmpfaengerAnzeige[] } | { ok: false; error: string }> {
  try {
    await absender();
    return { ok: true, zeilen: await ladeEmpfaenger(mailingId) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Empfänger konnten nicht geladen werden." };
  }
}

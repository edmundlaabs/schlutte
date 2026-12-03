/**
 * Text und HTML der Update-Mail. Rein, getestet in mail.test.ts.
 *
 *   Hallo {Vorname},
 *   in der Schlutte hat sich Folgendes geändert:
 *   Abnahme            (Überschrift wie eingegeben, wenn die Punkte „# Bereich“-Zeilen enthalten)
 *   • {Punkt}
 *   [In der Schlutte ansehen]
 *   Fragen? Einfach auf diese Mail antworten.
 *   {Vorname Nachname des Absenders}
 */
import { baueMailHtml, type MailAbschnitt } from "../mail/layout.ts";
import { istUeberschrift } from "./entwurf.ts";

export type UpdateMailInhalt = {
  betreff: string;
  einleitung: string;
  punkte: string[];
  /** Vor- und Nachname des auslösenden Admins/CEO. */
  absenderName: string;
};

export const LINK_LABEL = "In der Schlutte ansehen";
export const FRAGEN = "Fragen? Einfach auf diese Mail antworten.";
export const FUSSNOTE = "Diese Mail geht an alle Mitarbeiter von Grabner Design mit eigener E-Mail-Adresse.";

/** Ziel des Knopfs: die „Was ist neu“-Liste in der Schlutte. Basis wie beim Abnahme-Link. */
export function updateLink(basisUrl: string): string {
  return `${basisUrl.trim().replace(/\/+$/, "")}/feedback#update-info`;
}

export function anrede(vorname: string | null | undefined): string {
  const v = (vorname ?? "").trim();
  return v ? `Hallo ${v},` : "Hallo,";
}

/** Punkte (mit „# Bereich“-Zeilen) → Abschnitte. Leere Abschnitte fallen weg; Punkte vor der ersten Überschrift ohne Titel. */
export function gliedere(punkte: readonly string[]): MailAbschnitt[] {
  const out: MailAbschnitt[] = [];
  let aktuell: MailAbschnitt = { punkte: [] };
  for (const roh of punkte) {
    const p = roh.trim();
    if (!p) continue;
    if (istUeberschrift(p)) {
      if (aktuell.punkte.length) out.push(aktuell);
      aktuell = { titel: p.replace(/^#+\s*/, "").trim() || undefined, punkte: [] };
    } else aktuell.punkte.push(p);
  }
  if (aktuell.punkte.length) out.push(aktuell);
  return out;
}

/** Prüft den Entwurf vor dem Senden; Rückgabe = Fehlertext oder null. */
export function pruefeInhalt(i: UpdateMailInhalt): string | null {
  if (!i.betreff.trim()) return "Bitte einen Betreff eingeben.";
  if (!gliedere(i.punkte).length) return "Die Mail hat keine Punkte. Bitte mindestens einen Punkt eintragen.";
  if (!i.absenderName.trim()) return "Absendername fehlt.";
  return null;
}

export function baueUpdateMail(
  i: UpdateMailInhalt,
  opt: { vorname?: string | null; basisUrl: string; test?: boolean }
): { subject: string; text: string; html: string } {
  const abschnitte = gliedere(i.punkte);
  const einleitung = i.einleitung.trim();
  const link = updateLink(opt.basisUrl);
  const hallo = anrede(opt.vorname);
  const subject = `${opt.test ? "[TEST] " : ""}${i.betreff.trim()}`;
  const text = [
    hallo,
    "",
    ...(einleitung ? [einleitung, ""] : []),
    ...abschnitte.flatMap((a, n) => [
      ...(n > 0 ? [""] : []),
      ...(a.titel ? [a.titel] : []),
      ...a.punkte.map((p) => `• ${p}`),
    ]),
    "",
    `${LINK_LABEL}: ${link}`,
    "",
    FRAGEN,
    i.absenderName.trim(),
    "",
    "--",
    FUSSNOTE,
  ].join("\n");
  const html = baueMailHtml({
    sprache: "de",
    anrede: hallo,
    absaetze: einleitung ? [einleitung] : [],
    abschnitte,
    link,
    linkLabel: LINK_LABEL,
    kontakt: FRAGEN,
    gruss: i.absenderName.trim(),
    fussnote: FUSSNOTE,
    basisUrl: opt.basisUrl,
  });
  return { subject, text, html };
}

/** Gespeicherter Inhalt (Spalte `text`): die Textfassung mit Platzhalter statt Vorname. */
export function inhaltAlsText(i: UpdateMailInhalt): string {
  return baueUpdateMail(i, { vorname: "{Vorname}", basisUrl: "{Schlutte}" }).text;
}

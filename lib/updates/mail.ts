/**
 * Text und HTML der Update-Mail. Rein, getestet in mail.test.ts.
 *
 *   Hallo {Vorname},
 *   in der Schlutte hat sich Folgendes geändert:
 *   • {Punkt}
 *   [In der Schlutte ansehen]
 *   Fragen? Einfach auf diese Mail antworten.
 *   {Vorname Nachname des Absenders}
 */
import { baueMailHtml } from "../mail/layout.ts";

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

/** Prüft den Entwurf vor dem Senden; Rückgabe = Fehlertext oder null. */
export function pruefeInhalt(i: UpdateMailInhalt): string | null {
  if (!i.betreff.trim()) return "Bitte einen Betreff eingeben.";
  if (!i.punkte.some((p) => p.trim())) return "Die Mail hat keine Punkte. Bitte mindestens einen Punkt eintragen.";
  if (!i.absenderName.trim()) return "Absendername fehlt.";
  return null;
}

export function baueUpdateMail(
  i: UpdateMailInhalt,
  opt: { vorname?: string | null; basisUrl: string; test?: boolean }
): { subject: string; text: string; html: string } {
  const punkte = i.punkte.map((p) => p.trim()).filter(Boolean);
  const einleitung = i.einleitung.trim();
  const link = updateLink(opt.basisUrl);
  const hallo = anrede(opt.vorname);
  const subject = `${opt.test ? "[TEST] " : ""}${i.betreff.trim()}`;
  const text = [
    hallo,
    "",
    ...(einleitung ? [einleitung, ""] : []),
    ...punkte.map((p) => `• ${p}`),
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
    punkte,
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

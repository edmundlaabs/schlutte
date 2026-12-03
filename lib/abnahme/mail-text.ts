import { formatDatum } from "./i18n.ts";
import type { Sprache, Teilnehmer } from "./types.ts";

/**
 * Zentrale Vorlage der Abnahme-Mail (seit 1.13.0). Der Kunde war bei der Abnahme dabei: Die Mail ist der schriftliche
 * Beleg, kein Bericht. Offene Punkte und Nachträge stehen nur im PDF, nie im Mailtext. Gleicher Text für alle Empfänger
 * (Teilnehmer, Mitarbeiter, Kopie). Reine Logik ohne Umgebung, getestet in mail-text.test.ts.
 */

/** Ersatzadresse für „Antworten“, wenn der durchführende Mitarbeiter keine E-Mail hinterlegt hat. */
export const ANTWORT_STANDARD = "info@grabner.design";

/** Telefon in der Mail: pauschal die Zentrale von Grabner Design (nicht je Mitarbeiter). */
export const TELEFON_GRABNER = "+49 (0) 76 26 / 977 21–0";

/**
 * Bietet /p/ einen Download der Originalfotos an? Stand 1.13.0: nein (nur Lightbox und PDF-Download). Erst wenn es
 * einen Download gibt, auf true setzen – dann sagt die Mail „ansehen und herunterladen“.
 */
export const ORIGINALE_DOWNLOAD = false;

export type MailAbsender = { name: string; email?: string | null };

export type AbnahmeMailEingabe = {
  sprache: Sprache;
  teilabnahme: boolean;
  projekt: string | null | undefined;
  kommission: string | null | undefined;
  kunde: string;
  /** Datum der Abnahme (ISO). */
  datum: string;
  /** Name für die Anrede (siehe anredeNameVon); null = „Guten Tag,“. */
  anredeName: string | null;
  absender: MailAbsender | null;
  /** Online-Link (/p/…) oder null (kein aktiver Link). */
  link: string | null;
  /** true = PDF über 10 MB, Mail geht ohne Anhang (PDF über den Link). */
  ohneAnhang?: boolean;
  /** Standard: ORIGINALE_DOWNLOAD. */
  downloadOriginale?: boolean;
};

export type AbnahmeMail = {
  subject: string;
  anrede: string;
  absaetze: string[];
  linkLabel: string;
  kopierenLabel: string;
  /** „Bei Fragen erreichen Sie mich direkt: …“ */
  kontakt: string;
  firma: string[];
  /** „Antworten auf diese E-Mail gehen an …“ */
  antwortHinweis: string;
  /** Reply-To: E-Mail des Mitarbeiters, sonst info@grabner.design. */
  replyTo: string;
  /** Text-Fassung (Fallback zur HTML-Mail). */
  text: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sauber = (s: string | null | undefined) => (s ?? "").trim();

/** Anrede: Teilnehmer mit Rolle „Kunde“ (bzw. „Customer“), sonst der Kundenname des Protokolls, sonst keiner. */
export function anredeNameVon(teilnehmer: readonly Pick<Teilnehmer, "name" | "rolle">[] | null | undefined, kunde: string | null | undefined): string | null {
  const k = (teilnehmer ?? []).find((t) => /^(kunde|customer)$/i.test(sauber(t.rolle)) && sauber(t.name));
  return sauber(k?.name) || sauber(kunde) || null;
}

export function abnahmeBetreff(e: Pick<AbnahmeMailEingabe, "sprache" | "teilabnahme" | "projekt" | "kommission" | "kunde" | "datum">): string {
  const en = e.sprache === "en";
  const art = en ? (e.teilabnahme ? "Your partial acceptance report" : "Your acceptance report") : (e.teilabnahme ? "Ihr Teilabnahmeprotokoll" : "Ihr Abnahmeprotokoll");
  const datum = formatDatum(e.datum, e.sprache);
  const bezug = sauber(e.projekt) || (sauber(e.kommission) ? `${en ? "Commission" : "Kommission"} ${sauber(e.kommission)}` : sauber(e.kunde));
  return bezug ? `${art} – ${bezug}, ${datum}` : `${art} – ${datum}`;
}

export function abnahmeMail(e: AbnahmeMailEingabe): AbnahmeMail {
  const en = e.sprache === "en";
  const datum = formatDatum(e.datum, e.sprache);
  const download = e.downloadOriginale ?? ORIGINALE_DOWNLOAD;
  const name = sauber(e.anredeName);
  const anrede = en ? (name ? `Dear ${name},` : "Hello,") : (name ? `Guten Tag ${name},` : "Guten Tag,");

  const abnahmeWort = en ? (e.teilabnahme ? "partial acceptance inspection" : "acceptance inspection") : (e.teilabnahme ? "Teilabnahme" : "Abnahme");
  const dank = en ? `thank you for the joint ${abnahmeWort} on ${datum}.` : `vielen Dank für die gemeinsame ${abnahmeWort} am ${datum}.`;
  const pdf = e.ohneAnhang && e.link
    ? (en
        ? "As discussed, the signed report is available as a PDF via the link below (the file is too large for an attachment)."
        : "Wie besprochen erhalten Sie das unterzeichnete Protokoll als PDF über den Link unten (die Datei ist für einen Anhang zu groß).")
    : (en ? "As discussed, please find the signed report attached as a PDF." : "Wie besprochen erhalten Sie hiermit das unterzeichnete Protokoll als PDF.");
  const fotos = e.link
    ? (en
        ? (download ? "You can view and download the photos online in full resolution." : "You can view the photos online in full resolution.")
        : (download ? "Die Fotos können Sie online in voller Auflösung ansehen und herunterladen." : "Die Fotos können Sie online in voller Auflösung ansehen."))
    : "";
  const absaetze = [[dank, pdf, fotos].filter(Boolean).join(" ")];

  const a = e.absender;
  const aName = sauber(a?.name);
  const aMail = sauber(a?.email) && EMAIL.test(sauber(a?.email)) ? sauber(a?.email) : "";
  const teile = [aName, TELEFON_GRABNER, aMail || ANTWORT_STANDARD];
  const kontakt = aName
    ? `${en ? "If you have any questions, please contact me directly" : "Bei Fragen erreichen Sie mich direkt"}: ${teile.join(" · ")}`
    : `${en ? "If you have any questions, please contact us" : "Bei Fragen erreichen Sie uns"}: ${TELEFON_GRABNER} · ${ANTWORT_STANDARD}`;
  const replyTo = aMail || ANTWORT_STANDARD;
  const antwortAn = aMail && aName ? aName : `Grabner Design (${ANTWORT_STANDARD})`;
  const antwortHinweis = en ? `Replies to this email go to ${antwortAn}.` : `Antworten auf diese E-Mail gehen an ${antwortAn}.`;
  const firma = ["Grabner Design GmbH", "Tüchlinger Weg 1, 79400 Kandern"];
  const linkLabel = en ? "View photos in full resolution" : "Fotos in voller Auflösung ansehen";
  const kopierenLabel = en ? "Or copy this link:" : "Oder diesen Link kopieren:";

  const text = [
    anrede,
    "",
    ...absaetze,
    ...(e.link ? ["", `${linkLabel}:`, e.link] : []),
    "",
    kontakt,
    "",
    ...firma,
    "",
    antwortHinweis,
  ].join("\n");

  return { subject: abnahmeBetreff(e), anrede, absaetze, linkLabel, kopierenLabel, kontakt, firma, antwortHinweis, replyTo, text };
}

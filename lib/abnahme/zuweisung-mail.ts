/**
 * Mail an den Mitarbeiter, dem ein Abnahmeprotokoll zugewiesen wurde (1.17.0). Rein, getestet in zuweisung-mail.test.ts.
 * Ton wie die Update-Mails an Mitarbeiter (du, „Hallo Vorname,“, „Fragen? Einfach auf diese Mail antworten.“, Name).
 *
 *   Betreff: Abnahmeprotokoll vorbereitet – {Kunde}, {Projekt}   (ohne Projekt: „, Kommission {Nr.}“; ohne beides: nur Kunde)
 *
 *   Hallo {Vorname},
 *   {Name Zuweisender} hat dir ein Abnahmeprotokoll zugewiesen.
 *   Abnahmeprotokoll vorbereitet:
 *   Kunde: … / Projekt: … / Kommission: … / Notiz: …   (nur befüllte Zeilen)
 *   [Abnahmeprotokoll öffnen]
 *   Oder diesen Link kopieren: {Link}
 *
 * Das Präfix „[TEST → …]“ bei MAIL_REDIRECT_TO setzt lib/mail/send.ts.
 */
import { baueMailHtml } from "../mail/layout.ts";
import { teileName } from "../mitarbeiter-name.ts";

export const NOTIZ_MAX = 500;
export const LINK_LABEL = "Abnahmeprotokoll öffnen";
export const KOPIEREN = "Oder diesen Link kopieren:";
export const FRAGEN = "Fragen? Einfach auf diese Mail antworten.";
export const FUSSNOTE = "Diese Mail kommt aus der Schlutte, weil dir ein Abnahmeprotokoll zugewiesen wurde.";

export type ZuweisungMailEingabe = {
  kunde: string;
  projekt?: string | null;
  kommission?: string | null;
  notiz?: string | null;
  /** Name des Empfängers aus `employees.name` („Vorname Nachname“). */
  empfaengerName?: string | null;
  /** Name der Person, die zuweist. */
  vonName?: string | null;
  link: string;
  basisUrl: string;
  /** Gibt es ein Reply-To? Ohne steht „Fragen? … antworten“ nicht in der Mail (Antwort ginge an den Absender). */
  mitAntwort: boolean;
};

const t = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ");

/** Notiz bereinigen: getrimmt, höchstens 500 Zeichen, leer = null. */
export function bereinigeNotiz(n: string | null | undefined): string | null {
  const s = (n ?? "").replace(/\r\n?/g, "\n").trim();
  return s ? s.slice(0, NOTIZ_MAX) : null;
}

export function zuweisungBetreff(i: Pick<ZuweisungMailEingabe, "kunde" | "projekt" | "kommission">): string {
  const kunde = t(i.kunde) || "ohne Kunde";
  const zusatz = t(i.projekt) || (t(i.kommission) ? `Kommission ${t(i.kommission)}` : "");
  return `Abnahmeprotokoll vorbereitet – ${kunde}${zusatz ? `, ${zusatz}` : ""}`;
}

export function zuweisungAnrede(name: string | null | undefined): string {
  const v = teileName(name).vorname.trim();
  return v ? `Hallo ${v},` : "Hallo,";
}

/** Angabenzeilen, nur befüllte (keine Platzhalter wie „—“). */
export function zuweisungAngaben(i: Pick<ZuweisungMailEingabe, "kunde" | "projekt" | "kommission" | "notiz">): [string, string][] {
  const notiz = bereinigeNotiz(i.notiz);
  const zeilen: [string, string | null][] = [
    ["Kunde", t(i.kunde) || null],
    ["Projekt", t(i.projekt) || null],
    ["Kommission", t(i.kommission) || null],
    ["Notiz", notiz],
  ];
  return zeilen.filter((z): z is [string, string] => Boolean(z[1]));
}

export function baueZuweisungMail(i: ZuweisungMailEingabe): { subject: string; text: string; html: string } {
  const subject = zuweisungBetreff(i);
  const anrede = zuweisungAnrede(i.empfaengerName);
  const von = t(i.vonName);
  const einleitung = von ? `${von} hat dir ein Abnahmeprotokoll zugewiesen.` : "Dir wurde ein Abnahmeprotokoll zugewiesen.";
  const angaben = zuweisungAngaben(i);
  const text = [
    anrede,
    "",
    einleitung,
    "",
    "Abnahmeprotokoll vorbereitet:",
    ...angaben.map(([k, v]) => `${k}: ${v}`),
    "",
    `${LINK_LABEL}: ${i.link}`,
    "",
    ...(i.mitAntwort ? [FRAGEN] : []),
    ...(von ? [von] : []),
    "",
    "--",
    FUSSNOTE,
  ].join("\n");
  const html = baueMailHtml({
    sprache: "de",
    anrede,
    absaetze: [einleitung],
    angaben: { titel: "Abnahmeprotokoll vorbereitet:", zeilen: angaben },
    link: i.link,
    linkLabel: LINK_LABEL,
    kopierenLabel: KOPIEREN,
    kontakt: i.mitAntwort ? FRAGEN : undefined,
    gruss: von || undefined,
    fussnote: FUSSNOTE,
    basisUrl: i.basisUrl,
  });
  return { subject, text, html };
}

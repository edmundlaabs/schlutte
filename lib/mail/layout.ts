/**
 * HTML-Layout der Abnahme-/Regie-Mails im Grabner-Design-Branding: Tabellen-Layout mit Inline-CSS (Apple Mail,
 * Outlook, Gmail), weiße Karte auf Papier-Hintergrund (bleibt im Dunkelmodus der Mailclients lesbar), PNG-Logo.
 */
/** Abschnitt einer Aufzählung: optionale Überschrift (z. B. „Abnahme“) und Punkte. */
export type MailAbschnitt = { titel?: string; punkte: string[] };

export type MailLayoutInput = {
  sprache: "de" | "en";
  anrede: string;
  /** Absätze (reiner Text; wird escaped). */
  absaetze: string[];
  /** Optional: Aufzählung nach den Absätzen (Update-Mails, „• Punkt“). */
  punkte?: string[];
  /** Optional: gegliederte Aufzählung mit Überschriften (Update-Mails). Hat Vorrang vor `punkte`. */
  abschnitte?: MailAbschnitt[];
  /** Optional: Angabenblock nach den Absätzen (Zuweisungs-Mail): fette Überschrift, darunter „Bezeichnung: Wert“-Zeilen. */
  angaben?: { titel: string; zeilen: [string, string][] };
  /**
   * Optional: fertiges HTML nach den Absätzen (Gerda-Wochen-Mail: Aufgabenblöcke). Der Aufrufer escaped selbst
   * (`esc`) – hier wird nichts mehr verändert.
   */
  bloeckeHtml?: string;
  /** Button + Klartext-Link – nur wenn ein Link vorhanden ist. */
  link?: string | null;
  /** Beschriftung des Buttons (Standard: „Fotos in voller Auflösung ansehen“). */
  linkLabel?: string;
  /** Zeile vor dem Link im Klartext (Standard: „Oder diesen Link kopieren:“). */
  kopierenLabel?: string;
  /** Basis-URL für das Logo (Standard: NEXT_PUBLIC_PUBLIC_BASE_URL). */
  basisUrl: string;
  /** Kontaktzeile vor dem Firmenblock („Bei Fragen erreichen Sie mich direkt: …“). */
  kontakt?: string;
  /** Optional: Gruß/Name nach der Kontaktzeile (Update-Mails: Name des Absenders). */
  gruss?: string;
  /** Firmenblock (Standard: Grabner Design GmbH, Anschrift). */
  firma?: string[];
  /** Fußzeile, z. B. „Antworten auf diese E-Mail gehen an …“. */
  fussnote: string;
};

const INK = "#0E0E0D";
const MUTED = "#5C5852";
const BRASS = "#A6824A";
const PAPER = "#F6F2EA";
const FONT = "'IBM Plex Sans','Helvetica Neue',Helvetica,Arial,sans-serif";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function baueMailHtml(i: MailLayoutInput): string {
  const en = i.sprache === "en";
  const basis = i.basisUrl.replace(/\/+$/, "");
  const absaetze = i.absaetze.map((a) => `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${esc(a)}</p>`).join("");
  const liste = (ps: string[]) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">${ps
      .map((p) => `<tr><td valign="top" style="padding:0 10px 10px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${BRASS};">&bull;</td><td valign="top" style="padding:0 0 10px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${esc(p)}</td></tr>`)
      .join("")}</table>`;
  const abschnitte = i.abschnitte?.length ? i.abschnitte : i.punkte?.length ? [{ punkte: i.punkte }] : [];
  const punkte = abschnitte
    .filter((a) => a.punkte.length)
    .map(
      (a) =>
        (a.titel
          ? `<p style="margin:8px 0 10px 0;font-family:${FONT};font-size:15px;line-height:1.4;font-weight:600;color:${INK};">${esc(a.titel)}</p>`
          : "") + liste(a.punkte)
    )
    .join("");
  const angaben = i.angaben && i.angaben.zeilen.length
    ? `<p style="margin:0 0 6px 0;font-family:${FONT};font-size:15px;line-height:1.55;font-weight:600;color:${INK};">${esc(i.angaben.titel)}</p><p style="margin:0 0 20px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${i.angaben.zeilen
        .map(([k, v]) => `<span style="color:${MUTED};">${esc(k)}:</span> ${esc(v).replace(/\n/g, "<br>")}`)
        .join("<br>")}</p>`
    : "";
  const linkLabel = i.linkLabel ?? (en ? "View photos in full resolution" : "Fotos in voller Auflösung ansehen");
  const kopieren = i.kopierenLabel ?? (en ? "Or copy this link:" : "Oder diesen Link kopieren:");
  const firma = i.firma ?? ["Grabner Design GmbH", "Tüchlinger Weg 1, 79400 Kandern"];
  const button = i.link
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 12px 0;"><tr><td style="background:${INK};border-radius:2px;">
<a href="${esc(i.link)}" style="display:inline-block;padding:14px 22px;font-family:${FONT};font-size:15px;font-weight:500;color:#FBF9F4;text-decoration:none;">${esc(linkLabel)}</a>
</td></tr></table>
<p style="margin:0 0 20px 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${MUTED};">${esc(kopieren)}<br><a href="${esc(i.link)}" style="color:${MUTED};word-break:break-all;">${esc(i.link)}</a></p>`
    : "";
  const kontakt = i.kontakt ? `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${esc(i.kontakt)}</p>` : "";
  const gruss = i.gruss ? `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${esc(i.gruss)}</p>` : "";
  const [firmaName, ...firmaRest] = firma;
  return `<!doctype html>
<html lang="${i.sprache}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>Grabner Design</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-top:3px solid ${BRASS};">
<tr><td style="padding:28px 32px 8px 32px;"><img src="${esc(basis)}/brand/grabner-logo-mail.png" width="140" alt="Grabner Design" style="display:block;border:0;height:auto;width:140px;"></td></tr>
<tr><td style="padding:16px 32px 8px 32px;">
<p style="margin:0 0 16px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};">${esc(i.anrede)}</p>
${absaetze}
${i.bloeckeHtml ?? ""}
${angaben}
${punkte}
${button}
${kontakt}
${gruss}
</td></tr>
<tr><td style="padding:0 32px 8px 32px;"><p style="margin:0;font-family:${FONT};font-size:14px;line-height:1.55;color:${INK};"><strong style="font-weight:500;">${esc(firmaName ?? "")}</strong>${firmaRest.map((z) => `<br>${esc(z)}`).join("")}</p></td></tr>
<tr><td style="padding:20px 32px 28px 32px;"><div style="border-top:1px solid #D9D2C5;padding-top:14px;font-family:${FONT};font-size:12px;line-height:1.5;color:${MUTED};">${esc(i.fussnote)}</div></td></tr>
</table></td></tr></table></body></html>`;
}

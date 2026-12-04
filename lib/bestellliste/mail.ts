/**
 * Mails der Bestellliste. Rein, getestet in mail.test.ts.
 *
 *  1. Mitarbeiter gibt die Liste bei Noah auf  → Mail an Noah mit allen Positionen + Link zur Bestellliste.
 *  2. Noah bestellt oder storniert (mit Bemerkung) → Mail an jeden Mitarbeiter, der Positionen auf der Liste hat,
 *     mit seinen eigenen Positionen, der Bemerkung und dem Link.
 */
import { baueMailHtml, type MailAbschnitt } from "../mail/layout.ts";

/** Wer die Bestellungen ausführt. */
export const BESTELLER = { name: "Noah", initials: "NOA", email: "noah.schreiber@grabner.design" } as const;

export const LINK_LABEL = "Zur Bestellliste";
export const FUSSNOTE = "Automatische Nachricht aus der Schlutte (Bestellliste).";

/** Position, wie sie in der Mail steht. */
export type MailPosition = {
  supplier: string;
  customSupplier?: string;
  article?: string;
  articleNumber?: string;
  quantity: number;
  note?: string;
  employeeInitials: string;
  urgent: boolean;
  deliverBy?: string;
};

export function bestelllisteLink(basisUrl: string): string {
  return `${basisUrl.trim().replace(/\/+$/, "")}/bestellliste`;
}

function datum(d?: string): string {
  if (!d) return "";
  const [y, m, t] = d.split("-");
  return y && m && t ? `${t}.${m}.${y}` : d;
}

export function lieferant(p: Pick<MailPosition, "supplier" | "customSupplier">): string {
  return p.supplier === "Sonstiges" && p.customSupplier ? p.customSupplier : p.supplier;
}

/** Eine Zeile je Position, z. B. „DRINGEND · 4× Spanplattenschrauben 4×40 · Art. 0153 40 · bis 12.12.2026 · von EL · Notiz“. */
export function positionsZeile(p: MailPosition, opt: { mitMitarbeiter?: boolean } = {}): string {
  return [
    p.urgent ? "DRINGEND" : null,
    `${p.quantity}× ${p.article?.trim() || "(ohne Beschreibung)"}`,
    p.articleNumber ? `Art. ${p.articleNumber}` : null,
    p.deliverBy ? `bis ${datum(p.deliverBy)}` : null,
    opt.mitMitarbeiter !== false ? `von ${p.employeeInitials}` : null,
    p.note?.trim() || null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Positionen nach Lieferant gegliedert (Reihenfolge des ersten Auftretens). */
export function nachLieferant(positionen: readonly MailPosition[], opt: { mitMitarbeiter?: boolean } = {}): MailAbschnitt[] {
  const map = new Map<string, string[]>();
  for (const p of positionen) {
    const k = lieferant(p);
    map.set(k, [...(map.get(k) ?? []), positionsZeile(p, opt)]);
  }
  return [...map].map(([titel, punkte]) => ({ titel, punkte }));
}

function alsText(abschnitte: MailAbschnitt[]): string[] {
  return abschnitte.flatMap((a, n) => [...(n > 0 ? [""] : []), ...(a.titel ? [a.titel] : []), ...a.punkte.map((p) => `• ${p}`)]);
}

export type FertigeMail = { subject: string; text: string; html: string };

/** Mail an Noah: neue Bestellung zum Aufgeben. */
export function baueAnfrageMail(args: {
  positionen: readonly MailPosition[];
  aufgegebenVon: string;
  basisUrl: string;
}): FertigeMail {
  const link = bestelllisteLink(args.basisUrl);
  const n = args.positionen.length;
  const dringend = args.positionen.some((p) => p.urgent);
  const subject = `${dringend ? "Dringend: " : ""}Neue Bestellung (${n} ${n === 1 ? "Position" : "Positionen"}) von ${args.aufgegebenVon}`;
  const absatz = `${args.aufgegebenVon} hat die Bestellliste bei dir aufgegeben. Bitte bestellen und in der Schlutte als „Bestellt“ markieren (oder stornieren); die Mitarbeiter bekommen dann automatisch Bescheid.`;
  const abschnitte = nachLieferant(args.positionen);
  const hallo = `Hallo ${BESTELLER.name},`;
  const text = [hallo, "", absatz, "", ...alsText(abschnitte), "", `${LINK_LABEL}: ${link}`, "", FUSSNOTE].join("\n");
  const html = baueMailHtml({
    sprache: "de",
    anrede: hallo,
    absaetze: [absatz],
    abschnitte,
    link,
    linkLabel: LINK_LABEL,
    basisUrl: args.basisUrl,
    fussnote: FUSSNOTE,
  });
  return { subject, text, html };
}

/** Mail an einen Mitarbeiter: Noah hat bestellt oder storniert. */
export function baueErledigtMail(args: {
  status: "bestellt" | "storniert";
  vorname?: string | null;
  positionen: readonly MailPosition[];
  bemerkung?: string | null;
  erledigtVon: string;
  basisUrl: string;
}): FertigeMail {
  const link = bestelllisteLink(args.basisUrl);
  const bestellt = args.status === "bestellt";
  const hallo = args.vorname?.trim() ? `Hallo ${args.vorname.trim()},` : "Hallo,";
  const subject = bestellt ? `${args.erledigtVon} hat deine Artikel bestellt` : `${args.erledigtVon} hat deine Bestellung storniert`;
  const absatz = bestellt
    ? `${args.erledigtVon} hat folgende Artikel von dir bestellt:`
    : `${args.erledigtVon} hat folgende Artikel von dir storniert, sie werden nicht bestellt:`;
  const bemerkung = args.bemerkung?.trim();
  const abschnitte = nachLieferant(args.positionen, { mitMitarbeiter: false });
  const bemerkungAbschnitt: MailAbschnitt[] = bemerkung ? [{ titel: `Bemerkung von ${args.erledigtVon}`, punkte: [bemerkung] }] : [];
  const text = [
    hallo,
    "",
    absatz,
    "",
    ...alsText(abschnitte),
    ...(bemerkung ? ["", `Bemerkung von ${args.erledigtVon}:`, bemerkung] : []),
    "",
    `${LINK_LABEL}: ${link}`,
    "",
    FUSSNOTE,
  ].join("\n");
  const html = baueMailHtml({
    sprache: "de",
    anrede: hallo,
    absaetze: [absatz],
    abschnitte: [...abschnitte, ...bemerkungAbschnitt],
    link,
    linkLabel: LINK_LABEL,
    basisUrl: args.basisUrl,
    fussnote: FUSSNOTE,
  });
  return { subject, text, html };
}

/** Wer eine Erledigt-Mail bekommt: jedes Kürzel, das Positionen im Stapel hat, mit genau seinen Positionen. */
export function positionenJeMitarbeiter<T extends Pick<MailPosition, "employeeInitials">>(positionen: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const p of positionen) {
    const k = p.employeeInitials.trim().toUpperCase();
    if (!k) continue;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return map;
}

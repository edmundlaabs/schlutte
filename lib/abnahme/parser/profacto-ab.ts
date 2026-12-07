import type { ParsedKopf, ParsedList, ParsedPosition, PdfPage, ProfactoFormat, TextItem } from "./types.ts";

/**
 * Parser für die Profacto-Auftragsbestätigung (AB). Liefert dieselbe `ParsedList` wie der Parser der
 * „Einfachen Positionsliste“ (profacto.ts), damit Build, Import, DB und Begehung unverändert bleiben.
 *
 * Layout (siehe docs/PROMPT_Abnahme_AB_Import.md): Briefkopf mit Adressblock links und Label/Wert-Paaren rechts,
 * „Projekt-Nr. 123456“ fett, darunter fett der Projekttitel, Anrede, dann eine Tabelle
 * „Pos. | Anz. ME | Bezeichnung | Einzelpreis | Gesamtpreis“. Raumzeilen sind fett ohne Pos./Anz.,
 * Positionen haben eine rechtsbündige Nummer in der Pos.-Spalte. Spalten werden je Seite aus dem Tabellenkopf
 * gelesen (keine festen x-Werte), alles ab der Einzelpreis-Spalte wird verworfen: Preise landen nirgends im Protokoll.
 */

/** Dokumente im AB-Layout. Ein Profacto-Angebot hätte dasselbe Layout: hier später `{ format: "angebot", titel: "Angebot" }`. */
export const DOKUMENTE_IM_AB_LAYOUT: readonly { format: Exclude<ProfactoFormat, "positionsliste">; titel: string }[] = [
  { format: "auftragsbestaetigung", titel: "Auftragsbestätigung" },
];

/** Zeilentoleranz in y (pt). */
const ROW_TOLERANCE = 3;
/** Toleranz für Spaltengrenzen (pt), z. B. leicht versetzte oder rechtsbündige Stücke. */
const SPALTE_TOL = 6;
/** Fette Zeile höchstens so weit unter der vorherigen = Fortsetzung des Positionstitels. */
const TITEL_FORTSETZUNG_MAX = 14;
/** Zeilen des Adressblocks liegen höchstens so weit auseinander. */
const ADRESSE_ABSTAND_MAX = 14;

export type Zeile = { y: number; items: TextItem[] };

/** Gruppiert die Textstücke einer Seite zu Zeilen (y von oben), innerhalb der Zeile nach x sortiert. */
export function zeilenDerSeite(page: PdfPage): Zeile[] {
  const items = page.items.filter((it) => it.str.trim() !== "").sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Zeile[] = [];
  for (const it of items) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(it.y - row.y) <= ROW_TOLERANCE) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  for (const row of rows) row.items.sort((a, b) => a.x - b.x);
  return rows;
}

/**
 * pdf.js trennt in der Profacto-AB ein großes „W“ wegen der Unterschneidung vom Rest des Wortes
 * („W andverkleidung“, „W inkel“). Ein einzelnes „W“ vor einem Kleinbuchstaben wird wieder angefügt.
 */
export const fugeWZusammen = (s: string) => s.replace(/(^|[\s(„"])W (?=[a-zäöüß])/g, "$1W");
const text = (items: TextItem[]) => fugeWZusammen(items.map((i) => i.str.trim()).join(" ").replace(/\s+/g, " ").trim());
const istStrich = (s: string) => /^[_\-–—.…\s]+$/.test(s);
/** Nur Betrag und/oder „€“ (z. B. „75,00“, „75,00 €“, „€“). */
const nurBetrag = (s: string) => /^[\d.,\s€]+$/.test(s) && /[\d€]/.test(s);
const normZeile = (s: string) => s.trim().replace(/[.,:;!]+$/, "").trim().toLocaleLowerCase("de");

type Tabellenkopf = { y: number; posX: number; anzX: number; bezX: number; preisX: number };

function findeTabellenkopf(rows: Zeile[]): Tabellenkopf | null {
  for (const row of rows) {
    const finde = (re: RegExp) => row.items.find((i) => re.test(i.str.trim()));
    const pos = finde(/^Pos\.?$/);
    const bez = finde(/^Bezeichnung$/);
    if (!pos || !bez) continue;
    const anz = finde(/^(Anz\.?|Menge)$/);
    const preis = finde(/^Einzelpreis$/) ?? finde(/^Gesamtpreis$/);
    return {
      y: Math.max(...row.items.map((i) => i.y)),
      posX: pos.x,
      // Ohne „Anz.“ liegt die Nummernspalte bis zur Mitte zwischen Pos. und Bezeichnung.
      anzX: anz?.x ?? (pos.x + bez.x) / 2,
      bezX: bez.x,
      preisX: preis?.x ?? Number.POSITIVE_INFINITY,
    };
  }
  return null;
}

/**
 * Format der PDF: Seite 1 mit fettem Dokumenttitel (z. B. „Auftragsbestätigung“) und einer Tabellenkopfzeile
 * mit „Pos.“ und „Bezeichnung“ → AB-Layout; sonst die bisherige „Einfache Positionsliste“.
 */
export function erkenneFormatAusSeiten(pages: PdfPage[]): ProfactoFormat {
  const erste = pages[0];
  if (!erste) return "positionsliste";
  const kopf = findeTabellenkopf(zeilenDerSeite(erste));
  if (!kopf) return "positionsliste";
  for (const d of DOKUMENTE_IM_AB_LAYOUT) {
    if (erste.items.some((i) => i.bold && i.str.trim() === d.titel)) return d.format;
  }
  return "positionsliste";
}

/** „2. OG Küche“ → { etage: "2. OG", name: "Küche" }. Ohne erkannte Etage bleibt der Name vollständig. */
export function teileEtage(titel: string): { etage: string; name: string } {
  const m = /^(\d+\s*\.\s*(?:OG|UG)|UG|KG|EG|DG|OG)(?=[\s\-–·:]|$)[\s\-–·:]*(.*)$/i.exec(titel.trim());
  if (!m || !m[2].trim()) return { etage: "", name: titel.trim() };
  const etage = m[1].replace(/\s*\.\s*/, ". ").toUpperCase();
  return { etage, name: m[2].trim() };
}

/** „D 79400 Kandern“ / „79400 Kandern“ / „CH-8142 Uitikon“ → Ort ohne Länderkürzel und PLZ. */
function ortAusPlzZeile(s: string): string | null {
  const m = /^(?:[A-Z]{1,3}\s*-?\s*)?\d{4,5}\s+(.+)$/.exec(s.trim());
  return m ? m[1].trim() : null;
}

/** „Hallo Max,“ → „Max“; „Sehr geehrter Herr Müller,“ → „Müller“; „Sehr geehrte Damen und Herren,“ → null. */
export function ansprechpartnerAusAnrede(s: string): string | null {
  const m = /^(?:hallo|guten\s+tag|liebe[rs]?|sehr\s+geehrte[rs]?)\s+(.+?)\s*,?\s*$/i.exec(s.trim());
  if (!m) return null;
  const rest = m[1].replace(/^(?:herr|frau)\s+/i, "").trim();
  if (!rest || /damen\s+und\s+herren/i.test(m[1])) return null;
  return rest;
}

function leseKopf(rows: Zeile[], tabellenkopfY: number, rechtsX: number): { kommissionNr: string; projekt: string; kunde: string; kopf: ParsedKopf } {
  const oben = rows.filter((r) => r.y < tabellenkopfY - 1);
  const links = oben
    .map((r) => ({ y: r.y, items: r.items.filter((i) => i.x < rechtsX - SPALTE_TOL) }))
    .filter((r) => r.items.length > 0);
  const kopf: ParsedKopf = {};

  // Projekt-Nr. und Projekttitel (fette Zeile direkt darunter, ohne Ort/Datum rechts).
  const projektIdx = links.findIndex((r) => /Projekt-?\s*Nr\.?/i.test(text(r.items)));
  const kommissionNr = projektIdx >= 0 ? (/Projekt-?\s*Nr\.?\s*:?\s*(\d{6})\b/i.exec(text(links[projektIdx].items))?.[1] ?? "") : "";
  let projekt = "";
  if (projektIdx >= 0) {
    const naechste = links[projektIdx + 1];
    if (naechste && naechste.items.every((i) => i.bold)) projekt = text(naechste.items);
  }

  // Adressblock links oberhalb von „Projekt-Nr.“: PLZ-Zeile suchen, dann nach oben bis zur Lücke.
  const vorProjekt = projektIdx >= 0 ? links.slice(0, projektIdx) : links;
  let kunde = "";
  for (let i = vorProjekt.length - 1; i >= 0; i--) {
    const z = text(vorProjekt[i].items);
    if (z.includes("|")) continue; // Absenderzeile („Firma | Straße | PLZ Ort“)
    const ort = ortAusPlzZeile(z);
    if (!ort) continue;
    kopf.ort = ort;
    let start = i;
    while (
      start > 0 &&
      vorProjekt[start].y - vorProjekt[start - 1].y <= ADRESSE_ABSTAND_MAX &&
      !text(vorProjekt[start - 1].items).includes("|")
    ) start--;
    if (start < i) kunde = text(vorProjekt[start].items);
    break;
  }

  // Anrede zwischen Projekt und Tabelle.
  for (const r of projektIdx >= 0 ? links.slice(projektIdx + 1) : links) {
    const a = ansprechpartnerAusAnrede(text(r.items));
    if (a) {
      kopf.ansprechpartner = a;
      break;
    }
  }

  // Label/Wert-Paare rechts (nur zur Anzeige im Import).
  for (const r of oben) {
    const rechts = r.items.filter((i) => i.x >= rechtsX - SPALTE_TOL);
    if (rechts.length < 2) continue;
    const label = rechts[0].str.trim();
    const wert = text(rechts.slice(1));
    if (DOKUMENTE_IM_AB_LAYOUT.some((d) => label.startsWith(d.titel)) && /-?Nr\.?:?$/.test(label)) kopf.abNr ??= wert;
    else if (/datum:?$/i.test(label) && DOKUMENTE_IM_AB_LAYOUT.some((d) => label.startsWith(d.titel))) kopf.abDatum ??= wert;
    else if (/^Sachbearbeiter/i.test(label)) kopf.sachbearbeiter ??= wert;
  }

  return { kommissionNr, projekt, kunde, kopf };
}

type Eintrag =
  | { art: "raum"; titel: string; text: string[] }
  | { art: "pos"; nr: string; menge: string | null; einheit: string | null; titel: string[]; text: string[] };

/** Menge/Einheit aus der Anz./ME-Spalte: „1 Std.“ (ein Stück) oder „1“ + „Std.“ (zwei Stücke). */
function mengeEinheit(s: string): { menge: string | null; einheit: string | null } {
  const m = /^([\d.,]+)\s*(.*)$/.exec(s.trim());
  if (!m) return { menge: null, einheit: s.trim() || null };
  return { menge: m[1], einheit: m[2].trim() || null };
}

export function parseProfactoAbPages(pages: PdfPage[]): ParsedList {
  const warnings: string[] = [];
  const format = erkenneFormatAusSeiten(pages);
  const eintraege: Eintrag[] = [];
  let kommissionNr = "";
  let projekt = "";
  let kunde = "";
  let kopf: ParsedKopf = {};
  let ende = false;

  pages.forEach((page, pageIndex) => {
    if (ende) return;
    const rows = zeilenDerSeite(page);
    const tk = findeTabellenkopf(rows);
    if (!tk) return; // Seiten ohne Tabelle (Zahlungsbedingungen, Widerruf …)
    if (pageIndex === 0) {
      const titel = page.items.find((i) => i.bold && DOKUMENTE_IM_AB_LAYOUT.some((d) => i.str.trim() === d.titel));
      const k = leseKopf(rows, tk.y, titel?.x ?? 300);
      ({ kommissionNr, projekt, kunde, kopf } = k);
    }

    let letzteY = Number.NEGATIVE_INFINITY; // Grundlinie der vorherigen Inhaltszeile auf dieser Seite
    for (const row of rows) {
      if (row.y <= tk.y + 1) continue;
      const alles = text(row.items);
      if (/Gesamtbetrag\s+Netto/i.test(alles)) {
        ende = true;
        break;
      }
      if (/^Zwischensumme/i.test(alles) || row.items.some((i) => /^Zwischensumme/i.test(i.str.trim())) || /Allgemeinen\s+Gesch(ä|a)ftsbedingungen/i.test(alles)) break;
      if (istStrich(alles)) continue;

      const links = row.items.filter((i) => i.x < tk.bezX - SPALTE_TOL);
      const bez = row.items.filter((i) => i.x >= tk.bezX - SPALTE_TOL && i.x < tk.preisX - SPALTE_TOL);
      const bezText = text(bez);
      const yRow = Math.max(...row.items.map((i) => i.y));

      const erstes = links[0];
      if (erstes && erstes.x < tk.anzX && /^\d{1,4}$/.test(erstes.str.trim())) {
        const { menge, einheit } = mengeEinheit(text(links.slice(1)));
        const fett = bez.filter((i) => i.bold);
        const titel = fett.length ? [text(fett)] : bezText && !nurBetrag(bezText) ? [bezText] : [];
        const normal = fett.length ? text(bez.filter((i) => !i.bold)) : "";
        eintraege.push({ art: "pos", nr: erstes.str.trim(), menge, einheit, titel, text: normal ? [normal] : [] });
        letzteY = yRow;
        continue;
      }

      if (!bezText || nurBetrag(bezText)) continue; // nur Betrag/„€“ (Preis-Spalte ist schon abgeschnitten)
      const cur = eintraege[eintraege.length - 1];
      if (bez.every((i) => i.bold)) {
        if (cur?.art === "pos" && cur.text.length === 0 && yRow - letzteY <= TITEL_FORTSETZUNG_MAX) {
          cur.titel.push(bezText);
        } else {
          eintraege.push({ art: "raum", titel: bezText, text: [] });
        }
      } else if (cur) {
        cur.text.push(bezText);
      }
      letzteY = yRow;
    }
  });

  let raum: string | null = null;
  const positionen: ParsedPosition[] = eintraege.map((e, index) => {
    if (e.art === "raum") {
      const { etage, name } = teileEtage(e.titel);
      raum = name;
      return { index, nr: "", menge: null, einheit: null, artikel: null, titel: name, langtext: e.text.join("\n").trim(), typ: "raum", raum: null, etage };
    }
    let kulanz = false;
    const zeilen: string[] = [];
    for (const z of e.text) {
      const n = normZeile(z);
      if (n === "kulanz") kulanz = true;
      else if (n === "aufwand auf nachweis" || nurBetrag(z)) continue;
      else zeilen.push(z);
    }
    let titel = e.titel.join(" ").replace(/\s+/g, " ").trim();
    if (!titel && zeilen.length) titel = zeilen.shift()!;
    if (/\bkulanz\b/i.test(titel)) kulanz = true;
    return {
      index, nr: e.nr, menge: e.menge, einheit: e.einheit, artikel: null, titel,
      langtext: zeilen.join("\n").trim(), typ: "abnahme", raum, kulanz,
    };
  });

  if (!kommissionNr) warnings.push("Projekt-/Kommissionsnummer im Kopf nicht gefunden.");
  if (!kunde) warnings.push("Kunde im Adressfeld nicht gefunden.");
  if (!positionen.some((p) => p.typ !== "raum")) warnings.push("Keine Positionen erkannt – ist das wirklich eine Profacto-Auftragsbestätigung?");
  const seen = new Map<string, number>();
  for (const p of positionen) if (p.typ !== "raum") seen.set(p.nr, (seen.get(p.nr) ?? 0) + 1);
  for (const [nr, n] of seen) if (n > 1) warnings.push(`Positionsnummer ${nr} kommt ${n}× vor.`);
  if (positionen.some((p) => p.typ === "abnahme" && p.raum === null)) {
    warnings.push("Positionen stehen vor der ersten Raum-Überschrift und landen im Raum „Allgemein“.");
  }

  return { kommissionNr, projekt, kunde, positionen, warnings, format, kopf };
}

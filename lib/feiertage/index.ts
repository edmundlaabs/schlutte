/**
 * Gesetzliche Feiertage Deutschland (je Bundesland) und Schweiz (Bund + Kantone) – rein berechnet, ohne externe API,
 * damit der Kalender auch offline funktioniert. Die Urlaubs-App nutzt weiter `lib/urlaub/feiertage.ts` (nur BW);
 * hier wird nur deren Osterformel und Datumsrechnung wiederverwendet.
 *
 * Quellen:
 * - DE: Feiertagsgesetze der Länder, Übersicht des Bundesministeriums des Innern
 *   („Gesetzliche Feiertage in Deutschland“, bmi.bund.de). Nur landesweite Feiertage; Feiertage, die nur in einzelnen
 *   Gemeinden gelten (Fronleichnam in Teilen von SN/TH, Mariä Himmelfahrt in Teilen BYs, Augsburger Friedensfest),
 *   sind nicht enthalten.
 * - CH: Bundesamt für Justiz, „Feiertage und kantonale Ruhetage“ (bj.admin.ch, Übersicht nach Kantonen) sowie die
 *   Ruhetags-/Feiertagsgesetze der Kantone. Bundesweit gesetzlich ist nur der 1. August (Art. 110 Abs. 3 BV).
 *   Kantone mit konfessionell oder kommunal unterschiedlichen Feiertagen sind in `CH_UNSICHER` vermerkt.
 */
import { addDays, parseISO, toISO, wochentag } from "../urlaub/datum.ts";
import { ostersonntag } from "../urlaub/feiertage.ts";

export type Feiertag = { datum: string; name: string; land: "DE" | "CH"; region: string };

// ─── Deutschland ─────────────────────────────────────────────────────────────

export const BUNDESLAENDER = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen",
  MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland",
  SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
} as const;
export type Bundesland = keyof typeof BUNDESLAENDER;

const pad = (n: number) => String(n).padStart(2, "0");
const tag = (jahr: number, monat: number, t: number) => `${jahr}-${pad(monat)}-${pad(t)}`;

/** Buß- und Bettag: Mittwoch vor dem 23. November. */
export function bussUndBettag(jahr: number): string {
  let d = tag(jahr, 11, 22);
  while (wochentag(d) !== 2) d = addDays(d, -1);
  return d;
}

type Regel = { name: string; datum: (jahr: number, ostern: string) => string; nur?: readonly string[] };

const fest = (monat: number, t: number) => (jahr: number) => tag(jahr, monat, t);
const ost = (n: number) => (_jahr: number, ostern: string) => addDays(ostern, n);

/** Seit wann gilt eine Regel (Jahr einschließlich). */
const DE_AB: Record<string, Partial<Record<Bundesland, number>>> = {
  "Internationaler Frauentag": { BE: 2019, MV: 2023 },
  Weltkindertag: { TH: 2019 },
  Reformationstag: { HB: 2018, HH: 2018, NI: 2018, SH: 2018 },
};

const DE_REGELN: Regel[] = [
  { name: "Neujahr", datum: fest(1, 1) },
  { name: "Heilige Drei Könige", datum: fest(1, 6), nur: ["BW", "BY", "ST"] },
  { name: "Internationaler Frauentag", datum: fest(3, 8), nur: ["BE", "MV"] },
  { name: "Karfreitag", datum: ost(-2) },
  { name: "Ostersonntag", datum: ost(0), nur: ["BB"] },
  { name: "Ostermontag", datum: ost(1) },
  { name: "Tag der Arbeit", datum: fest(5, 1) },
  { name: "Christi Himmelfahrt", datum: ost(39) },
  { name: "Pfingstsonntag", datum: ost(49), nur: ["BB"] },
  { name: "Pfingstmontag", datum: ost(50) },
  { name: "Fronleichnam", datum: ost(60), nur: ["BW", "BY", "HE", "NW", "RP", "SL"] },
  { name: "Mariä Himmelfahrt", datum: fest(8, 15), nur: ["SL"] },
  { name: "Weltkindertag", datum: fest(9, 20), nur: ["TH"] },
  { name: "Tag der Deutschen Einheit", datum: fest(10, 3) },
  { name: "Reformationstag", datum: fest(10, 31), nur: ["BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH"] },
  { name: "Allerheiligen", datum: fest(11, 1), nur: ["BW", "BY", "NW", "RP", "SL"] },
  { name: "Buß- und Bettag", datum: (j) => bussUndBettag(j), nur: ["SN"] },
  { name: "1. Weihnachtstag", datum: fest(12, 25) },
  { name: "2. Weihnachtstag", datum: fest(12, 26) },
];

export function feiertageDE(jahr: number, land: Bundesland): Feiertag[] {
  const ostern = ostersonntag(jahr);
  return DE_REGELN.filter((r) => (!r.nur || r.nur.includes(land)) && jahr >= (DE_AB[r.name]?.[land] ?? 0))
    .map((r) => ({ datum: r.datum(jahr, ostern), name: r.name, land: "DE" as const, region: land }))
    .sort((a, b) => a.datum.localeCompare(b.datum));
}

// ─── Schweiz ─────────────────────────────────────────────────────────────────

export const KANTONE = {
  AG: "Aargau", AI: "Appenzell Innerrhoden", AR: "Appenzell Ausserrhoden", BE: "Bern", BL: "Basel-Landschaft",
  BS: "Basel-Stadt", FR: "Freiburg", GE: "Genf", GL: "Glarus", GR: "Graubünden", JU: "Jura", LU: "Luzern",
  NE: "Neuenburg", NW: "Nidwalden", OW: "Obwalden", SG: "St. Gallen", SH: "Schaffhausen", SO: "Solothurn",
  SZ: "Schwyz", TG: "Thurgau", TI: "Tessin", UR: "Uri", VD: "Waadt", VS: "Wallis", ZG: "Zug", ZH: "Zürich",
} as const;
export type Kanton = keyof typeof KANTONE;

/** n-ter Wochentag (0 = Mo … 6 = So) eines Monats. */
function nterWochentag(jahr: number, monat: number, wt: number, n: number): string {
  let d = tag(jahr, monat, 1);
  while (wochentag(d) !== wt) d = addDays(d, 1);
  return addDays(d, 7 * (n - 1));
}

/** Näfelser Fahrt (GL): erster Donnerstag im April; fällt er auf den Gründonnerstag, eine Woche später. */
export function naefelserFahrt(jahr: number): string {
  const d = nterWochentag(jahr, 4, 3, 1);
  return d === addDays(ostersonntag(jahr), -3) ? addDays(d, 7) : d;
}
/** Jeûne genevois (GE): Donnerstag nach dem ersten Sonntag im September. */
export const jeuneGenevois = (jahr: number) => addDays(nterWochentag(jahr, 9, 6, 1), 4);
/** Lundi du Jeûne (VD, NE): Montag nach dem Eidgenössischen Dank-, Buss- und Bettag (3. Sonntag im September). */
export const lundiDuJeune = (jahr: number) => addDays(nterWochentag(jahr, 9, 6, 3), 1);

/** Feiertags-Bausteine der Kantone (Kürzel → Name, Datum). */
const CH_TAGE: Record<string, Regel> = {
  neujahr: { name: "Neujahr", datum: fest(1, 1) },
  berchtold: { name: "Berchtoldstag", datum: fest(1, 2) },
  dreikoenige: { name: "Heilige Drei Könige", datum: fest(1, 6) },
  republikNE: { name: "Instauration de la République", datum: fest(3, 1) },
  josef: { name: "Josefstag", datum: fest(3, 19) },
  naefels: { name: "Näfelser Fahrt", datum: (j) => naefelserFahrt(j) },
  karfreitag: { name: "Karfreitag", datum: ost(-2) },
  ostermontag: { name: "Ostermontag", datum: ost(1) },
  ersterMai: { name: "Tag der Arbeit", datum: fest(5, 1) },
  auffahrt: { name: "Auffahrt", datum: ost(39) },
  pfingstmontag: { name: "Pfingstmontag", datum: ost(50) },
  fronleichnam: { name: "Fronleichnam", datum: ost(60) },
  plebiszitJU: { name: "Commémoration du plébiscite jurassien", datum: fest(6, 23) },
  peterPaul: { name: "St. Peter und Paul", datum: fest(6, 29) },
  mariaHimmelfahrt: { name: "Mariä Himmelfahrt", datum: fest(8, 15) },
  jeuneGE: { name: "Jeûne genevois", datum: (j) => jeuneGenevois(j) },
  lundiJeune: { name: "Lundi du Jeûne", datum: (j) => lundiDuJeune(j) },
  mauritius: { name: "Mauritiustag", datum: fest(9, 22) },
  bruderKlaus: { name: "Bruder Klaus", datum: fest(9, 25) },
  allerheiligen: { name: "Allerheiligen", datum: fest(11, 1) },
  empfaengnis: { name: "Mariä Empfängnis", datum: fest(12, 8) },
  weihnachten: { name: "Weihnachten", datum: fest(12, 25) },
  stephan: { name: "Stephanstag", datum: fest(12, 26) },
  restaurationGE: { name: "Restauration de la République", datum: fest(12, 31) },
};

const KATH = ["fronleichnam", "mariaHimmelfahrt", "allerheiligen", "empfaengnis"] as const;
const BASIS = ["neujahr", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "weihnachten", "stephan"] as const;

/**
 * Kantonale Feiertage (ohne den 1. August, der für alle gilt). Datentabelle nach der Übersicht des Bundesamts für
 * Justiz bzw. den kantonalen Ruhetagsgesetzen; Stand Dezember 2026.
 */
export const CH_KANTONSTAGE: Record<Kanton, readonly (keyof typeof CH_TAGE)[]> = {
  ZH: [...BASIS, "berchtold", "ersterMai"],
  BE: [...BASIS, "berchtold"],
  LU: [...BASIS, "berchtold", ...KATH],
  UR: [...BASIS, "dreikoenige", "josef", ...KATH],
  SZ: [...BASIS, "dreikoenige", "josef", ...KATH],
  OW: [...BASIS, "berchtold", ...KATH, "bruderKlaus"],
  NW: [...BASIS, "josef", ...KATH],
  GL: [...BASIS, "berchtold", "naefels", "allerheiligen"],
  ZG: [...BASIS, "berchtold", ...KATH],
  FR: ["neujahr", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "weihnachten", ...KATH],
  SO: ["neujahr", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "weihnachten", "stephan", ...KATH],
  BS: [...BASIS, "ersterMai"],
  BL: [...BASIS, "ersterMai"],
  SH: [...BASIS, "berchtold", "ersterMai"],
  AR: [...BASIS],
  AI: [...BASIS, ...KATH, "mauritius"],
  SG: [...BASIS, "allerheiligen"],
  GR: [...BASIS],
  AG: [...BASIS, "berchtold"],
  TG: [...BASIS, "berchtold", "ersterMai"],
  TI: ["neujahr", "dreikoenige", "josef", "ostermontag", "ersterMai", "auffahrt", "pfingstmontag", "peterPaul", ...KATH, "weihnachten", "stephan"],
  VD: ["neujahr", "berchtold", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "lundiJeune", "weihnachten"],
  VS: ["neujahr", "josef", "auffahrt", ...KATH, "weihnachten"],
  NE: ["neujahr", "republikNE", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "lundiJeune", "weihnachten"],
  GE: ["neujahr", "karfreitag", "ostermontag", "auffahrt", "pfingstmontag", "jeuneGE", "weihnachten", "restaurationGE"],
  JU: ["neujahr", "berchtold", "karfreitag", "ostermontag", "ersterMai", "auffahrt", "pfingstmontag", "plebiszitJU", ...KATH, "weihnachten"],
};

/**
 * Kantone, deren Regeln nicht eindeutig sind (konfessionell/kommunal verschieden oder nur halbe Tage). Diese Liste
 * steht auch im Bericht zur Version 1.12.0 und sollte gegen die aktuelle kantonale Rechtslage geprüft werden.
 */
export const CH_UNSICHER: Partial<Record<Kanton, string>> = {
  AG: "Katholische Feiertage (Fronleichnam, Mariä Himmelfahrt, Allerheiligen, Mariä Empfängnis) gelten nur in einzelnen Bezirken.",
  FR: "Reformierte Gemeinden: Berchtoldstag/Stephanstag statt katholischer Feiertage.",
  SO: "1. Mai nur ab Mittag; katholische Feiertage teils kommunal.",
  GR: "Katholische Feiertage kommunal verschieden.",
  VS: "Ostermontag, Pfingstmontag, Stephanstag sind keine gesetzlichen Feiertage, aber üblich arbeitsfrei.",
  NE: "2. Januar und 26. Dezember nur, wenn Neujahr bzw. Weihnachten auf einen Sonntag fallen (nicht abgebildet).",
  OW: "Berchtoldstag unsicher.",
  ZG: "Berchtoldstag unsicher.",
  LU: "Berchtoldstag unsicher (verbreitet arbeitsfrei).",
  GL: "Näfelser Fahrt: Verschiebung bei Karwoche vereinfacht (nur Gründonnerstag).",
  ZH: "Sechseläuten und Knabenschiessen (Stadt Zürich, halbe Tage) nicht enthalten.",
};

export function feiertageCH(jahr: number, kantone: readonly Kanton[]): Feiertag[] {
  const ostern = ostersonntag(jahr);
  const out: Feiertag[] = [{ datum: tag(jahr, 8, 1), name: "Bundesfeiertag", land: "CH", region: "CH" }];
  for (const k of kantone) {
    for (const key of CH_KANTONSTAGE[k] ?? []) {
      const r = CH_TAGE[key];
      out.push({ datum: r.datum(jahr, ostern), name: r.name, land: "CH", region: k });
    }
  }
  return out.sort((a, b) => a.datum.localeCompare(b.datum) || a.region.localeCompare(b.region));
}

// ─── Kalender-Helfer ─────────────────────────────────────────────────────────

/** ISO-8601-Kalenderwoche eines ISO-Tags. */
export function kalenderwoche(iso: string): number {
  const donnerstag = addDays(iso, 3 - wochentag(iso));
  const jahresbeginn = parseISO(`${donnerstag.slice(0, 4)}-01-01`);
  return Math.floor((parseISO(donnerstag).getTime() - jahresbeginn.getTime()) / 86400000 / 7) + 1;
}

/** Wochen eines Monats (Montag zuerst), je 7 ISO-Tage inkl. der angrenzenden Tage der Nachbarmonate. */
export function monatsWochen(jahr: number, monat: number): string[][] {
  const erster = tag(jahr, monat, 1);
  let start = addDays(erster, -wochentag(erster));
  const letzter = toISO(new Date(Date.UTC(jahr, monat, 0)));
  const wochen: string[][] = [];
  while (start <= letzter) {
    wochen.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
    start = addDays(start, 7);
  }
  return wochen;
}

export type FeiertagsAuswahl = { de: boolean; bundesland: Bundesland; ch: boolean; kantone: Kanton[] };
export const STANDARD_AUSWAHL: FeiertagsAuswahl = { de: true, bundesland: "BW", ch: false, kantone: [] };

/** Alle gewählten Feiertage eines Monats (monat 1–12), nach Datum sortiert. */
export function feiertageImMonat(jahr: number, monat: number, a: FeiertagsAuswahl): Feiertag[] {
  const praefix = `${jahr}-${pad(monat)}-`;
  return [...(a.de ? feiertageDE(jahr, a.bundesland) : []), ...(a.ch ? feiertageCH(jahr, a.kantone) : [])]
    .filter((f) => f.datum.startsWith(praefix))
    .sort((x, y) => x.datum.localeCompare(y.datum) || x.land.localeCompare(y.land));
}

/** Liest die gespeicherte Auswahl robust (unbekannte Werte → Standard). */
export function leseAuswahl(roh: unknown): FeiertagsAuswahl {
  const r = (roh && typeof roh === "object" ? roh : {}) as Record<string, unknown>;
  const land = typeof r.bundesland === "string" && r.bundesland in BUNDESLAENDER ? (r.bundesland as Bundesland) : "BW";
  const kantone = Array.isArray(r.kantone) ? r.kantone.filter((k): k is Kanton => typeof k === "string" && k in KANTONE) : [];
  return { de: r.de !== false, bundesland: land, ch: r.ch === true, kantone };
}

/** Gleiche Feiertage (Datum + Name + Land) zusammenfassen, Regionen sammeln: „Neujahr · CH: BS, ZH“. */
export function gruppiereFeiertage(liste: readonly Feiertag[]): { datum: string; name: string; land: "DE" | "CH"; regionen: string[] }[] {
  const m = new Map<string, { datum: string; name: string; land: "DE" | "CH"; regionen: string[] }>();
  for (const f of liste) {
    const k = `${f.datum}|${f.land}|${f.name}`;
    const e = m.get(k);
    if (e) { if (!e.regionen.includes(f.region)) e.regionen.push(f.region); }
    else m.set(k, { datum: f.datum, name: f.name, land: f.land, regionen: [f.region] });
  }
  return [...m.values()];
}

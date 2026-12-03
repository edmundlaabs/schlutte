import type { ProtokollDoc, Vorlage } from "./types.ts";

const norm = (t: string) => t.trim().replace(/\s+/g, " ").toLocaleLowerCase("de");

/** Feste Prüfpunkte, immer zuerst und in dieser Reihenfolge (DE → EN). */
export const FESTE_PRUEFPUNKTE: readonly { de: string; en: string }[] = [
  { de: "Optik", en: "Appearance" },
  { de: "Funktion", en: "Function" },
  { de: "LED-Beleuchtung", en: "LED lighting" },
];

/** Englischer Text eines festen Prüfpunkts (sonst leer → der deutsche Text wird übernommen). */
export function englischFuerPruefpunkt(textDe: string): string {
  return FESTE_PRUEFPUNKTE.find((f) => norm(f.de) === norm(textDe))?.en ?? "";
}

export type HaeufigerPruefpunkt = { text: string; n: number };

/**
 * Zählt Prüfpunkt-Texte (Server: über alle Protokolle). Dubletten werden zusammengeführt (getrimmt, Leerraum,
 * Groß-/Kleinschreibung); Schreibweise = häufigste, bei Gleichstand die erste. Sortierung: Häufigkeit absteigend,
 * bei Gleichstand alphabetisch. Die festen Prüfpunkte fallen weg (sie stehen immer vorne).
 */
export function zaehlePruefpunkte(texte: readonly string[], max = 60): HaeufigerPruefpunkt[] {
  const fest = new Set(FESTE_PRUEFPUNKTE.map((f) => norm(f.de)));
  const m = new Map<string, { n: number; schreib: Map<string, number> }>();
  for (const roh of texte) {
    const t = (roh ?? "").trim().replace(/\s+/g, " ");
    if (!t) continue;
    const k = norm(t);
    if (fest.has(k)) continue;
    const e = m.get(k) ?? { n: 0, schreib: new Map<string, number>() };
    e.n++;
    e.schreib.set(t, (e.schreib.get(t) ?? 0) + 1);
    m.set(k, e);
  }
  return [...m.values()]
    .map((e) => ({ text: [...e.schreib.entries()].sort((a, b) => b[1] - a[1])[0][0], n: e.n }))
    .sort((a, b) => b.n - a.n || a.text.localeCompare(b.text, "de"))
    .slice(0, max);
}

/**
 * Vorschläge für die Prüfpunkt-„TagCloud“ (bei „+ Prüfpunkt“ und im Positionsdialog):
 * 1. immer zuerst Optik, Funktion, LED-Beleuchtung;
 * 2. danach die häufigsten Texte über alle Protokolle (`haeufig`, vom Server, offline auf dem Gerät gespeichert),
 *    zusammengeführt mit den Texten des aktuellen Protokolls (auch lokal neu eingegebene, noch nicht synchronisierte);
 *    Häufigkeit absteigend, bei Gleichstand alphabetisch;
 * 3. zuletzt Texte aus den lokal vorhandenen Möbeltyp-Daten (Altbestand).
 * Bereits gesetzte Punkte der Position (`vorhanden`) fallen weg. Rein lesend.
 */
export function pruefpunktVorschlaege(
  doc: Pick<ProtokollDoc, "positionen">,
  haeufig: readonly HaeufigerPruefpunkt[],
  vorlagen: readonly Vorlage[] = [],
  vorhanden: readonly string[] = [],
  max = 24
): string[] {
  const fest = new Set(FESTE_PRUEFPUNKTE.map((f) => norm(f.de)));
  const zaehler = new Map<string, HaeufigerPruefpunkt>();
  for (const h of haeufig) {
    const k = norm(h.text);
    if (!k || fest.has(k) || zaehler.has(k)) continue;
    zaehler.set(k, { text: h.text.trim(), n: h.n });
  }
  // Texte des aktuellen Protokolls, die der Server (noch) nicht kennt, zählen mit ihrer Anzahl im Protokoll.
  const lokal = zaehlePruefpunkte(doc.positionen.flatMap((p) => p.pruefpunkte.map((k) => k.textDe)), 1000);
  for (const l of lokal) if (!zaehler.has(norm(l.text))) zaehler.set(norm(l.text), l);
  const sortiert = [...zaehler.values()].sort((a, b) => b.n - a.n || a.text.localeCompare(b.text, "de"));
  const rest: string[] = [];
  for (const v of vorlagen) if (v.aktiv) for (const p of v.punkte) rest.push(p.de);

  const weg = new Set(vorhanden.map(norm));
  const out: string[] = [];
  const nimm = (t: string) => {
    const k = norm(t);
    if (!k || weg.has(k)) return;
    weg.add(k);
    out.push(t.trim());
  };
  FESTE_PRUEFPUNKTE.forEach((f) => nimm(f.de));
  sortiert.forEach((e) => nimm(e.text));
  rest.forEach(nimm);
  return out.slice(0, max);
}

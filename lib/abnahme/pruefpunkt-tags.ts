import type { ProtokollDoc, Vorlage } from "./types.ts";

const norm = (t: string) => t.trim().toLocaleLowerCase("de");

/**
 * Vorschläge für die Prüfpunkt-„TagCloud“: Prüfpunkte, die im Protokoll schon vorkommen (häufigste zuerst), danach
 * Texte der auf dem Gerät vorhandenen Möbeltyp-Daten. Bereits gesetzte Punkte der Position (`vorhanden`) fallen weg.
 * Rein lesend; Schreibweise der ersten Fundstelle.
 */
export function pruefpunktVorschlaege(doc: ProtokollDoc, vorlagen: readonly Vorlage[], vorhanden: readonly string[] = [], max = 24): string[] {
  const zaehler = new Map<string, { text: string; n: number; reihe: number }>();
  let reihe = 0;
  const zaehle = (text: string, gewicht: number) => {
    const t = text.trim();
    if (!t) return;
    const k = norm(t);
    const e = zaehler.get(k);
    if (e) e.n += gewicht;
    else zaehler.set(k, { text: t, n: gewicht, reihe: reihe++ });
  };
  for (const p of doc.positionen) for (const k of p.pruefpunkte) zaehle(k.textDe, 1000);
  for (const v of vorlagen) if (v.aktiv) for (const p of v.punkte) zaehle(p.de, 1);
  const weg = new Set(vorhanden.map(norm));
  return [...zaehler.entries()]
    .filter(([k]) => !weg.has(k))
    .sort((a, b) => b[1].n - a[1].n || a[1].reihe - b[1].reihe)
    .slice(0, max)
    .map(([, e]) => e.text);
}

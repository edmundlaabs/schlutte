import type { Position, ProtokollDoc, Raum } from "./types.ts";

/**
 * 2. Abnahme: neues Protokoll, das nur die ausgewählten Punkte des ursprünglichen enthält (Räume/Positionen/Prüfpunkte
 * mit neuen IDs, alles auf „offen“). Verknüpfung über `folgeVon`; `parentId` bleibt den Nachtrags-Versionen vorbehalten.
 */
export type PunktRef = { positionId: string; pruefpunktId: string | null };

export function erzeugeZweiteAbnahme(alt: ProtokollDoc, punkte: PunktRef[], neueId: string): ProtokollDoc {
  if (punkte.length === 0) throw new Error("Bitte mindestens einen Punkt wählen.");
  const gewaehlt = new Map<string, Set<string | null>>();
  for (const p of punkte) {
    const set = gewaehlt.get(p.positionId) ?? new Set<string | null>();
    set.add(p.pruefpunktId);
    gewaehlt.set(p.positionId, set);
  }
  const positionenAlt = alt.positionen.filter((p) => gewaehlt.has(p.id)).sort((a, b) => a.sort - b.sort);
  if (positionenAlt.length === 0) throw new Error("Die gewählten Punkte gibt es im Protokoll nicht.");

  const raumIdsAlt = new Set(positionenAlt.map((p) => p.raumId));
  const raeumeAlt = alt.raeume.filter((r) => raumIdsAlt.has(r.id)).sort((a, b) => a.sort - b.sort);
  const raumMap = new Map(raeumeAlt.map((r) => [r.id, crypto.randomUUID()]));
  const raeume: Raum[] = raeumeAlt.map((r, i) => ({ ...r, id: raumMap.get(r.id)!, sort: i, bemerkung: "" }));

  const positionen: Position[] = positionenAlt.map((p, i) => {
    const sel = gewaehlt.get(p.id)!;
    const pruefpunkte = p.pruefpunkte
      .filter((k) => sel.has(k.id))
      .map((k, j) => ({ ...k, id: crypto.randomUUID(), sort: j, status: "offen" as const, bemerkung: "" }));
    return {
      ...p, id: crypto.randomUUID(), raumId: p.raumId ? raumMap.get(p.raumId) ?? null : null, sort: i, relevant: true,
      status: "offen", bemerkung: "", pruefpunkte,
    };
  });

  return {
    ...alt,
    id: neueId, version: 1, parentId: null, folgeVon: alt.id, status: "bereit", quelle: "manuell",
    titel: `2. Abnahme${alt.titel.trim() ? ` – ${alt.titel.trim()}` : ""}`,
    beginnAt: null, abgeschlossenAt: null, originalPath: null, pdfPath: null, pdfMailPath: null,
    publicToken: null, publicAktiv: true, publicErstelltAt: null, publicWiderrufenAt: null, rev: 0,
    bemerkung: "", teilnehmer: [], pflegeanleitung: false, abnehmerName: "",
    // 1.12.0: Abschluss-Angaben neu erfassen; Art ergibt sich beim Abschluss (auch die 2. Abnahme kann Teilabnahme sein).
    grabnerordner: false, weitereMitarbeiter: [], abnahmeArt: undefined,
    raeume, positionen, maengel: [], fotos: [], objektFotos: [], unterschriften: [], kundenwuensche: [],
  };
}

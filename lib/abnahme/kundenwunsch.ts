import type { Kundenwunsch, KundenwunschFoto, ProtokollDoc } from "./types.ts";

/**
 * Kundenwünsche = Nachträge (seit 1.13.0 so benannt): Zusatzwünsche während der Abnahme. Keine Mängel, nicht in der
 * Mängelstatistik. Jeder Nachtrag hat eine feste Nummer NT<n> je Kommission (siehe Migration 20261205): Das Gerät vergibt
 * offline eine vorläufige Nummer, der Server bestätigt oder ersetzt sie beim Sync. Löschen oder Sortieren ändert sie nie.
 */

export const kundenwuenscheVon = (doc: Pick<ProtokollDoc, "kundenwuensche">): Kundenwunsch[] =>
  [...(doc.kundenwuensche ?? [])].sort((a, b) => a.sort - b.sort);

/** Alle Fotos eines Nachtrags: altes Einzelfoto zuerst, dann die weiteren (seit 1.13.0). */
export const wunschFotosVon = (w: Pick<Kundenwunsch, "foto" | "fotos">): KundenwunschFoto[] => [...(w.foto ? [w.foto] : []), ...(w.fotos ?? [])];

/** „NT3“ bzw. leer, wenn (Altdaten) keine Nummer vergeben ist. */
export const ntLabel = (w: Pick<Kundenwunsch, "nr">): string => (w.nr && w.nr > 0 ? `NT${w.nr}` : "");

/** Nächste vorläufige Nummer auf dem Gerät: höchste bekannte (Server beim letzten Laden/Sync, eigene Einträge) + 1. */
export function naechsteNtNr(doc: Pick<ProtokollDoc, "kundenwuensche" | "ntHoechste">): number {
  const eigene = (doc.kundenwuensche ?? []).map((w) => w.nr ?? 0);
  return Math.max(doc.ntHoechste ?? 0, 0, ...eigene) + 1;
}

export type WunschEingabe = { text: string; raumId: string | null; position: string; foto?: KundenwunschFoto | null; fotos?: KundenwunschFoto[] };

function pruefe(doc: ProtokollDoc, e: WunschEingabe): void {
  if (!e.text.trim()) throw new Error("Bitte eine Beschreibung eingeben.");
  if (e.raumId && !doc.raeume.some((r) => r.id === e.raumId)) throw new Error("Raum nicht gefunden.");
}

export function fuegeWunschHinzu(doc: ProtokollDoc, e: WunschEingabe, id: string = crypto.randomUUID()): ProtokollDoc {
  pruefe(doc, e);
  const liste = kundenwuenscheVon(doc);
  const w: Kundenwunsch = {
    id, sort: liste.length, text: e.text.trim(), raumId: e.raumId, position: e.position.trim(), foto: e.foto ?? null,
    fotos: e.fotos ?? [], nr: naechsteNtNr(doc), nrVorlaeufig: true, ursprungId: id,
  };
  return { ...doc, kundenwuensche: [...liste, w] };
}

/** Ändert Text, Raum und Position; das Einzelfoto bleibt, außer `foto` ist angegeben (null = entfernen). Nummer bleibt. */
export function aendereWunsch(doc: ProtokollDoc, id: string, e: WunschEingabe): { doc: ProtokollDoc; entferntesFoto: string | null } {
  pruefe(doc, e);
  const alt = (doc.kundenwuensche ?? []).find((w) => w.id === id);
  if (!alt) throw new Error("Eintrag nicht gefunden.");
  const foto = e.foto === undefined ? alt.foto : e.foto;
  const entfernt = alt.foto && alt.foto.id !== foto?.id ? alt.foto.id : null;
  return {
    entferntesFoto: entfernt,
    doc: { ...doc, kundenwuensche: (doc.kundenwuensche ?? []).map((w) => (w.id === id ? { ...w, text: e.text.trim(), raumId: e.raumId, position: e.position.trim(), foto } : w)) },
  };
}

/** Hängt Fotos an einen Nachtrag (Kamera oder Datei, mehrere). */
export function fuegeWunschFotosHinzu(doc: ProtokollDoc, id: string, neu: KundenwunschFoto[]): ProtokollDoc {
  if (!(doc.kundenwuensche ?? []).some((w) => w.id === id)) throw new Error("Eintrag nicht gefunden.");
  return { ...doc, kundenwuensche: (doc.kundenwuensche ?? []).map((w) => (w.id === id ? { ...w, fotos: [...(w.fotos ?? []), ...neu] } : w)) };
}

/** Entfernt ein Foto (Einzelfoto oder weiteres); liefert die ID zum Aufräumen des lokalen Blobs. */
export function entferneWunschFoto(doc: ProtokollDoc, id: string, fotoId: string): { doc: ProtokollDoc; entferntesFoto: string | null } {
  const w = (doc.kundenwuensche ?? []).find((x) => x.id === id);
  if (!w) throw new Error("Eintrag nicht gefunden.");
  const treffer = w.foto?.id === fotoId || (w.fotos ?? []).some((f) => f.id === fotoId);
  if (!treffer) return { doc, entferntesFoto: null };
  return {
    entferntesFoto: fotoId,
    doc: {
      ...doc,
      kundenwuensche: (doc.kundenwuensche ?? []).map((x) =>
        x.id === id ? { ...x, foto: x.foto?.id === fotoId ? null : x.foto, fotos: (x.fotos ?? []).filter((f) => f.id !== fotoId) } : x
      ),
    },
  };
}

/** Löscht einen Eintrag; liefert die ID seines (ersten) Fotos und alle Foto-IDs (lokale Blobs werden entfernt). Nummern bleiben. */
export function loescheWunsch(doc: ProtokollDoc, id: string): { doc: ProtokollDoc; entferntesFoto: string | null; entfernteFotos: string[] } {
  const alt = (doc.kundenwuensche ?? []).find((w) => w.id === id);
  if (!alt) throw new Error("Eintrag nicht gefunden.");
  const ids = wunschFotosVon(alt).map((f) => f.id);
  return {
    entferntesFoto: ids[0] ?? null,
    entfernteFotos: ids,
    doc: { ...doc, kundenwuensche: (doc.kundenwuensche ?? []).filter((w) => w.id !== id).sort((a, b) => a.sort - b.sort).map((w, i) => ({ ...w, sort: i })) },
  };
}

/** Storage-Pfade der Wunschfotos (für signierte URLs): 1600 px und Vorschau (PDF nutzt die Vorschau). */
export const wunschFotoPfade = (doc: Pick<ProtokollDoc, "kundenwuensche">): string[] =>
  (doc.kundenwuensche ?? []).flatMap((w) => wunschFotosVon(w)).flatMap((f) => [f.path, f.pathThumb]).filter((p): p is string => Boolean(p));

/** Einträge für die Nummernvergabe auf dem Server (Reihenfolge wie angezeigt). */
export const ntEintraege = (doc: Pick<ProtokollDoc, "kundenwuensche">): { wunschId: string; ursprung: string; nr: number | null }[] =>
  kundenwuenscheVon(doc).map((w) => ({ wunschId: w.id, ursprung: w.ursprungId || w.id, nr: w.nr && w.nr > 0 ? w.nr : null }));

/**
 * Übernimmt die vom Server bestätigten Nummern (Wunsch-ID → Nummer). Einträge, die erst während des Syncs entstanden,
 * bleiben vorläufig. `hoechste` aktualisiert die Grundlage für weitere vorläufige Nummern.
 */
export function wendeNtNummernAn<T extends Pick<ProtokollDoc, "kundenwuensche" | "ntHoechste">>(doc: T, nummern: Record<string, number>, hoechste?: number): T {
  if (!doc.kundenwuensche) return hoechste === undefined ? doc : { ...doc, ntHoechste: Math.max(doc.ntHoechste ?? 0, hoechste) };
  return {
    ...doc,
    ...(hoechste !== undefined ? { ntHoechste: Math.max(doc.ntHoechste ?? 0, hoechste) } : {}),
    kundenwuensche: doc.kundenwuensche.map((w) => (w.id in nummern ? { ...w, nr: nummern[w.id], nrVorlaeufig: false, ursprungId: w.ursprungId || w.id } : w)),
  };
}

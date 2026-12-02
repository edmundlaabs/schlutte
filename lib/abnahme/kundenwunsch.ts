import type { Kundenwunsch, KundenwunschFoto, ProtokollDoc } from "./types.ts";

/** Kundenwünsche („Nachtrag kundenseitig“): Zusatzwünsche während der Abnahme. Keine Mängel, nicht in der Mängelstatistik. */

export const kundenwuenscheVon = (doc: Pick<ProtokollDoc, "kundenwuensche">): Kundenwunsch[] =>
  [...(doc.kundenwuensche ?? [])].sort((a, b) => a.sort - b.sort);

export type WunschEingabe = { text: string; raumId: string | null; position: string; foto?: KundenwunschFoto | null };

function pruefe(doc: ProtokollDoc, e: WunschEingabe): void {
  if (!e.text.trim()) throw new Error("Bitte eine Beschreibung eingeben.");
  if (e.raumId && !doc.raeume.some((r) => r.id === e.raumId)) throw new Error("Raum nicht gefunden.");
}

export function fuegeWunschHinzu(doc: ProtokollDoc, e: WunschEingabe, id: string = crypto.randomUUID()): ProtokollDoc {
  pruefe(doc, e);
  const liste = kundenwuenscheVon(doc);
  const w: Kundenwunsch = { id, sort: liste.length, text: e.text.trim(), raumId: e.raumId, position: e.position.trim(), foto: e.foto ?? null };
  return { ...doc, kundenwuensche: [...liste, w] };
}

/** Ändert Text, Raum und Position; das Foto bleibt, außer `foto` ist angegeben (null = entfernen). */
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

/** Löscht einen Eintrag; liefert die ID seines Fotos (lokaler Blob wird dann entfernt). */
export function loescheWunsch(doc: ProtokollDoc, id: string): { doc: ProtokollDoc; entferntesFoto: string | null } {
  const alt = (doc.kundenwuensche ?? []).find((w) => w.id === id);
  if (!alt) throw new Error("Eintrag nicht gefunden.");
  return {
    entferntesFoto: alt.foto?.id ?? null,
    doc: { ...doc, kundenwuensche: (doc.kundenwuensche ?? []).filter((w) => w.id !== id).sort((a, b) => a.sort - b.sort).map((w, i) => ({ ...w, sort: i })) },
  };
}

/** Storage-Pfade der Wunschfotos (für signierte URLs). */
export const wunschFotoPfade = (doc: Pick<ProtokollDoc, "kundenwuensche">): string[] =>
  (doc.kundenwuensche ?? []).map((w) => w.foto?.path).filter((p): p is string => Boolean(p));

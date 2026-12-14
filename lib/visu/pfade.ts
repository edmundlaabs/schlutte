/**
 * Speicherpfade im privaten Bucket `visu` (deterministisch, damit Pfade nie getrennt vom Ergebnis verloren gehen).
 * {projekt_id}/{ansicht_id}/original.png, …/original_vorschau.jpg, …/bereinigt.png, …/v{nr}.png, …/v{nr}_vorschau.jpg
 */

export const BUCKET = "visu";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const istUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

function ordner(projektId: string, ansichtId: string): string {
  if (!istUuid(projektId) || !istUuid(ansichtId)) throw new Error("Ungültige Kennung.");
  return `${projektId.toLowerCase()}/${ansichtId.toLowerCase()}`;
}

export const pfade = {
  ordner,
  original: (p: string, a: string) => `${ordner(p, a)}/original.png`,
  originalVorschau: (p: string, a: string) => `${ordner(p, a)}/original_vorschau.jpg`,
  bereinigt: (p: string, a: string) => `${ordner(p, a)}/bereinigt.png`,
  version: (p: string, a: string, nr: number) => `${ordner(p, a)}/v${versionsNr(nr)}.png`,
  versionVorschau: (p: string, a: string, nr: number) => `${ordner(p, a)}/v${versionsNr(nr)}_vorschau.jpg`,
};

function versionsNr(nr: number): number {
  if (!Number.isInteger(nr) || nr < 1) throw new Error("Ungültige Versionsnummer.");
  return nr;
}

/** Kommissionsnummer: genau 6 Ziffern, leer = ohne. */
export function normalisiereKommission(v: unknown): { ok: true; nr: string | null } | { ok: false } {
  const t = typeof v === "string" ? v.replace(/\s+/g, "") : "";
  if (!t) return { ok: true, nr: null };
  return /^\d{6}$/.test(t) ? { ok: true, nr: t } : { ok: false };
}

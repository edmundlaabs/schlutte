import type { ProtokollDoc } from "./types.ts";
import { kundenwuenscheVon, ntLabel, wunschFotosVon } from "./kundenwunsch.ts";

/**
 * Nachträge für den Kunden (PDF und öffentliche Seite /p/). WHITELIST: Hier werden ausschließlich NT-Nummer,
 * Beschreibung, Bezug (Raum · Position) und Fotos gelesen. Interne Angaben der Nachtragsliste (Stunden, Mitarbeiter,
 * Erledigt, Notizen) liegen in eigenen Tabellen und werden nie geladen; zusätzliche Felder am Kundenwunsch werden
 * bewusst nicht durchgereicht (neues Objekt je Eintrag, keine Spreads). Getestet in nachtraege-kunde.test.ts.
 */
export type KundenNachtragFoto = { id: string; path: string | null; pathThumb: string | null; pathOriginal: string | null; breite: number; hoehe: number };
export type KundenNachtrag = { nr: string; text: string; bezug: string; fotos: KundenNachtragFoto[] };

export function nachtraegeFuerKunde(doc: Pick<ProtokollDoc, "kundenwuensche" | "raeume">): KundenNachtrag[] {
  return kundenwuenscheVon(doc).map((w) => {
    const raum = doc.raeume.find((r) => r.id === w.raumId)?.name ?? "";
    return {
      nr: ntLabel(w),
      text: String(w.text ?? "").trim(),
      bezug: [raum, String(w.position ?? "").trim()].filter(Boolean).join(" · "),
      fotos: wunschFotosVon(w).map((f) => ({
        id: f.id, path: f.path ?? null, pathThumb: f.pathThumb ?? null, pathOriginal: f.pathOriginal ?? null, breite: Number(f.breite) || 0, hoehe: Number(f.hoehe) || 0,
      })),
    };
  });
}

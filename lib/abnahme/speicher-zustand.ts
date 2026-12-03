/**
 * Zustand des schwebenden Speichern-Knopfs der Mängelliste (1.12.0). Reine Logik, getestet.
 * „Gespeichert“ erscheint erst, wenn der Server alle Änderungen bestätigt hat.
 */
export type SpeicherArt = "ruhig" | "akzent" | "laeuft" | "fehler";
export type SpeicherStand = { laufend: number; fehlgeschlagen: number; erneutFehlgeschlagen: boolean };

export function speicherZustand(s: SpeicherStand): { art: SpeicherArt; text: string; klickbar: boolean } {
  if (s.laufend > 0) return { art: "laeuft", text: "Speichert …", klickbar: false };
  if (s.fehlgeschlagen > 0 && s.erneutFehlgeschlagen) return { art: "fehler", text: "Fehler – erneut versuchen", klickbar: true };
  if (s.fehlgeschlagen > 0) {
    return { art: "akzent", text: `${s.fehlgeschlagen} Änderung${s.fehlgeschlagen === 1 ? "" : "en"} nicht gespeichert – Speichern`, klickbar: true };
  }
  return { art: "ruhig", text: "Alles gespeichert", klickbar: false };
}

/** Ungespeichert = laufend oder fehlgeschlagen (für die Warnung beim Verlassen der Seite). */
export const hatUngespeichertes = (s: SpeicherStand): boolean => s.laufend + s.fehlgeschlagen > 0;

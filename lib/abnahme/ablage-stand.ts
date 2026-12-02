/**
 * Kleiner Client-Store für den „Aktualisieren“-Knopf: Die Ablage (Server-Komponente) meldet ihre sichtbaren Dokument-IDs,
 * der Knopf vergleicht sie vor und nach dem Neuladen, um „X neue Protokolle“ zu melden. Reine Logik ohne React, testbar.
 */

let ids: string[] | null = null;

export const setzeAblageIds = (neu: string[] | null) => {
  ids = neu;
};
export const leseAblageIds = (): string[] | null => ids;

/** Wie viele IDs sind neu hinzugekommen? (Gelöschte zählen nicht.) */
export function anzahlNeu(vorher: readonly string[] | null, nachher: readonly string[] | null): number {
  if (!vorher || !nachher) return 0;
  const alt = new Set(vorher);
  return nachher.filter((i) => !alt.has(i)).length;
}

export function aktualisiertMeldung(neu: number): string {
  if (neu <= 0) return "Keine neuen Protokolle";
  return `Aktualisiert – ${neu} ${neu === 1 ? "neues Protokoll" : "neue Protokolle"}`;
}

/** Automatische Aktualisierung höchstens einmal pro Minute. */
export function darfAutoAktualisieren(jetzt: number, letzte: number | null, minAbstandMs = 60_000): boolean {
  return letzte === null || jetzt - letzte >= minAbstandMs;
}

export function uhrzeit(d: Date): string {
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

/** Hat der Server eine neuere Fassung als die lokale Basis? */
export function serverNeuer(serverRev: number | null | undefined, lokalRev: number | null | undefined): boolean {
  return typeof serverRev === "number" && typeof lokalRev === "number" && serverRev > lokalRev;
}

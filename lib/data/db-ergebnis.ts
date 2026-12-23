/**
 * Auswertung von Supabase-Antworten für Kommissionen, Dokumente und Bestellliste.
 * Regel: Fehler werden gezeigt, nie durch Beispieldaten oder leere Listen verdeckt.
 */
type DbFehler = { code?: string | null; message?: string | null } | null | undefined;

export const KEINE_BERECHTIGUNG = "Dafür fehlt dir die Freischaltung. Bitte an einen Administrator wenden.";

/** Supabase-Fehler → Error mit deutscher Meldung. */
export function dbFehler(error: DbFehler, kontext: string): Error {
  console.error(`${kontext}:`, error?.code, error?.message);
  if (error?.code === "42501" || error?.message?.includes("row-level security")) {
    return new Error(`${kontext}: ${KEINE_BERECHTIGUNG}`);
  }
  return new Error(`${kontext}.${error?.message ? ` (${error.message})` : ""}`);
}

/**
 * Für Ändern und Löschen mit `.select("id")`: Sperrt die Datenbank den Zugriff, kommt kein Fehler, sondern
 * eine leere Liste. Ohne diese Prüfung würde die App „gespeichert“ melden, obwohl nichts passiert ist.
 */
export function pruefeTreffer(zeilen: readonly unknown[] | null | undefined, kontext: string): void {
  if (!zeilen || zeilen.length === 0) {
    throw new Error(`${kontext}: Eintrag nicht gefunden oder keine Freischaltung.`);
  }
}

/** Suchtext für PostgREST-`or`-Filter: Zeichen mit Sonderbedeutung entfernen. */
export function suchtext(q: string): string {
  return q.trim().replace(/[%,()*\\"]/g, " ").replace(/\s+/g, " ").trim();
}

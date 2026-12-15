/**
 * Reihenfolge der Zugänge-Matrix (/admin/zugaenge): erst CEO und Admin, dann
 * Mitarbeiter, je Gruppe alphabetisch nach Namen (deutsch, ohne Groß-/Kleinschreibung);
 * Spalten alphabetisch nach App-Titel.
 * Reine Funktion ohne Server-Abhängigkeiten, damit sie testbar bleibt.
 */

export type ZugangGruppe = "leitung" | "mitarbeiter";

export const ZUGANG_GRUPPEN: readonly { key: ZugangGruppe; title: string }[] = [
  { key: "leitung", title: "CEO und Admin" },
  { key: "mitarbeiter", title: "Mitarbeiter" },
];

const sortierer = new Intl.Collator("de", { sensitivity: "base", numeric: true });

/** Teilt Zeilen in die Gruppen auf und sortiert jede alphabetisch. Leere Gruppen fallen weg. */
export function gruppiereZugaenge<T extends { name: string; isAdmin: boolean }>(
  rows: readonly T[]
): { key: ZugangGruppe; title: string; rows: T[] }[] {
  return ZUGANG_GRUPPEN.map((g) => ({
    ...g,
    rows: rows
      .filter((r) => (g.key === "leitung") === r.isAdmin)
      .sort((a, b) => sortierer.compare(a.name.trim(), b.name.trim())),
  })).filter((g) => g.rows.length > 0);
}

/** Spalten (Apps) alphabetisch nach Titel; in der Matrix bewusst nicht nach den Gruppen der Startseite. */
export function sortiereSpalten<T extends { title: string }>(apps: readonly T[]): T[] {
  return [...apps].sort((a, b) => sortierer.compare(a.title, b.title));
}

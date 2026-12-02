/** Nachtragsliste: interne Stundenerfassung zu den Kundenwünschen. Reine Logik (ohne Datenbank), testbar. */

export type NachtragZeit = {
  id: string;
  wunschId: string;
  employeeId: string | null;
  employeeName: string;
  stunden: number;
  datum: string | null; // JJJJ-MM-TT
  notiz: string;
};

/** Stunden auf 0,25 genau; ungültig (negativ, NaN, > 999) → null. Komma oder Punkt als Dezimaltrenner. */
export function parseStunden(eingabe: string | number): number | null {
  const n = typeof eingabe === "number" ? eingabe : Number(String(eingabe).trim().replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 999) return null;
  return Math.round(n * 4) / 4;
}

export function formatStunden(n: number): string {
  return `${(Math.round(n * 100) / 100).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} h`;
}

export const summeStunden = (zeiten: readonly Pick<NachtragZeit, "stunden">[]): number =>
  Math.round(zeiten.reduce((n, z) => n + z.stunden, 0) * 100) / 100;

/** Summe je Mitarbeiter (nach Name), absteigend nach Stunden. */
export function summeJeMitarbeiter(zeiten: readonly NachtragZeit[]): { name: string; stunden: number }[] {
  const m = new Map<string, number>();
  for (const z of zeiten) m.set(z.employeeName, (m.get(z.employeeName) ?? 0) + z.stunden);
  return [...m.entries()].map(([name, stunden]) => ({ name, stunden: Math.round(stunden * 100) / 100 })).sort((a, b) => b.stunden - a.stunden || a.name.localeCompare(b.name, "de"));
}

export const zeitenZu = (zeiten: readonly NachtragZeit[], wunschId: string): NachtragZeit[] => zeiten.filter((z) => z.wunschId === wunschId);

/** Übernahme in eine 2. Abnahme: Text + Stelle (Raumname und Position als Freitext), ohne Foto (Fotos bleiben beim Quellprotokoll). */
export function wunschFuerUebernahme(w: { text: string; position: string }, raumName: string | null): { text: string; position: string } {
  return { text: w.text, position: [raumName, w.position].map((s) => (s ?? "").trim()).filter(Boolean).join(" · ") };
}

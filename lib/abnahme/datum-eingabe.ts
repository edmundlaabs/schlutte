/**
 * Datum anpassen in der Abnahme (1.26.3): Umrechnung zwischen gespeichertem Zeitstempel (ISO) und den Eingabefeldern
 * `<input type="date">` / `<input type="datetime-local">` (beide in Ortszeit des Geräts). Ein Weg für alle Datumsfelder:
 * Abnahme-Datum, Unterschriften, „behoben“, „anerkannt“ im Regiebericht.
 */

const zwei = (n: number) => String(n).padStart(2, "0");

function alsDate(w: string | number | Date | null | undefined): Date | null {
  if (w === null || w === undefined || w === "") return null;
  const d = w instanceof Date ? w : new Date(w);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Zeitstempel → Wert für `datetime-local` (JJJJ-MM-TTThh:mm, Ortszeit); ungültig → "". */
export function alsDatumZeitEingabe(w: string | number | Date | null | undefined): string {
  const d = alsDate(w);
  if (!d) return "";
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/** Wert aus `datetime-local` → ISO; leer/ungültig → null. */
export function ausDatumZeitEingabe(wert: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wert.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Zeitstempel → Wert für `date` (JJJJ-MM-TT, Ortszeit); ungültig → "". */
export function alsDatumEingabe(w: string | number | Date | null | undefined): string {
  return alsDatumZeitEingabe(w).slice(0, 10);
}

/**
 * Wert aus `date` → ISO. Ohne Uhrzeit gilt 12:00 Ortszeit, damit der Tag in jeder Zeitzone gleich bleibt; mit `uhrzeitVon`
 * bleibt die Uhrzeit eines bestehenden Zeitstempels erhalten (nur der Tag ändert sich). Leer/ungültig → null.
 */
export function ausDatumEingabe(wert: string, uhrzeitVon?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert.trim());
  if (!m) return null;
  const alt = alsDate(uhrzeitVon ?? null);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), alt ? alt.getHours() : 12, alt ? alt.getMinutes() : 0);
  if (Number.isNaN(d.getTime()) || d.getDate() !== Number(m[3])) return null;
  return d.toISOString();
}

/** Plausibel für ein Datum in der Abnahme: ab 2020 und höchstens einen Tag in der Zukunft (Zeitzonen). */
export function datumPlausibel(iso: string | null | undefined, jetzt: Date = new Date()): boolean {
  const d = alsDate(iso);
  if (!d) return false;
  return d.getFullYear() >= 2020 && d.getTime() <= jetzt.getTime() + 36 * 3600 * 1000;
}

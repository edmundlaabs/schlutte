/**
 * Zeitplan der Gerda-Wochen-Mail (1.27.0). Rein, getestet in zeitplan.test.ts.
 *
 * Ein stündlicher Lauf ermittelt die aktuelle volle Stunde in Europe/Berlin (Slot) und verschickt an alle, deren
 * Einstellung (Wochentage ISO 1–7, Stunde 0–23) passt. Berlin hat immer ganze Stunden Abstand zu UTC, die volle Stunde
 * in Berlin ist also die volle Stunde in UTC.
 * Zeitumstellung: im Frühjahr fällt 02:00 aus → wer 2 Uhr eingestellt hat, bekommt die Mail um 03:00 (Slot danach);
 * im Herbst gibt es 02:00 zweimal → nur der erste Slot zählt. Verpasste Läufe werden nicht nachgeholt.
 */

export const STANDARD_EINSTELLUNG: GerdaMailEinstellung = { aktiv: true, wochentage: [7], stunde: 11 };
export const WOCHENTAGE_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;
export const WOCHENTAGE_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;

export type GerdaMailEinstellung = { aktiv: boolean; wochentage: number[]; stunde: number };

const STUNDE_MS = 3_600_000;

/** Slot = Beginn der aktuellen vollen Stunde (UTC-Zeitpunkt). */
export function slotVon(jetzt: Date): Date {
  return new Date(Math.floor(jetzt.getTime() / STUNDE_MS) * STUNDE_MS);
}

/** Ortszeit in Berlin: ISO-Wochentag (1 = Mo … 7 = So), Stunde, Datum. */
export function berlin(d: Date): { wochentag: number; stunde: number; datum: string; tag: number; monat: number; jahr: number } {
  const teile = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => teile.find((p) => p.type === t)?.value ?? "";
  const wt = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  const jahr = Number(get("year")), monat = Number(get("month")), tag = Number(get("day"));
  return { wochentag: wt, stunde: Number(get("hour")), datum: `${get("year")}-${get("month")}-${get("day")}`, tag, monat, jahr };
}

/** Stunden (Berliner Ortszeit), die in diesem Slot „dran“ sind (meist eine; im Frühjahr zwei, im Herbst evtl. keine). */
export function faelligeStunden(slot: Date): number[] {
  const jetzt = berlin(slot);
  const vorher = berlin(new Date(slot.getTime() - STUNDE_MS));
  if (vorher.stunde === jetzt.stunde) return []; // Herbst: zweites 02:00 – schon im ersten Slot verschickt
  const out = [jetzt.stunde];
  // Frühjahr: von 01:59 auf 03:00 – die ausgefallene Stunde (2) holt dieser Slot nach.
  if (vorher.datum === jetzt.datum && jetzt.stunde - vorher.stunde === 2) out.unshift(jetzt.stunde - 1);
  return out;
}

/** Gilt die Einstellung für diesen Slot? */
export function istFaellig(e: GerdaMailEinstellung, slot: Date): boolean {
  if (!e.aktiv) return false;
  const b = berlin(slot);
  return e.wochentage.includes(b.wochentag) && faelligeStunden(slot).includes(e.stunde);
}

/** Zeile aus der Datenbank (oder keine) → gültige Einstellung (fehlt die Zeile, gilt der Standard). */
export function normalisiere(row: { aktiv?: unknown; wochentage?: unknown; stunde?: unknown } | null | undefined): GerdaMailEinstellung {
  if (!row) return { ...STANDARD_EINSTELLUNG, wochentage: [...STANDARD_EINSTELLUNG.wochentage] };
  const tage = Array.isArray(row.wochentage) ? [...new Set(row.wochentage.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort() : [];
  const stunde = Number(row.stunde);
  return {
    aktiv: row.aktiv !== false,
    wochentage: tage.length ? tage : [7],
    stunde: Number.isInteger(stunde) && stunde >= 0 && stunde <= 23 ? stunde : 11,
  };
}

/** Prüft eine Eingabe aus dem Formular. Rückgabe: Fehlertext oder null. */
export function pruefeEinstellung(e: { aktiv: boolean; wochentage: number[]; stunde: number }): string | null {
  if (e.aktiv && e.wochentage.length === 0) return "Bitte mindestens einen Wochentag wählen (oder die Mail ausschalten).";
  if (e.wochentage.some((t) => !Number.isInteger(t) || t < 1 || t > 7)) return "Ungültiger Wochentag.";
  if (!Number.isInteger(e.stunde) || e.stunde < 0 || e.stunde > 23) return "Bitte eine volle Stunde zwischen 0 und 23 Uhr wählen.";
  return null;
}

/** Nächster Versand-Slot ab `jetzt` (exklusive laufender Stunde, wenn sie schon begonnen hat) oder null, wenn aus. */
export function naechsterVersand(e: GerdaMailEinstellung, jetzt: Date): Date | null {
  if (!e.aktiv || e.wochentage.length === 0) return null;
  let s = slotVon(jetzt);
  if (s.getTime() < jetzt.getTime()) s = new Date(s.getTime() + STUNDE_MS);
  for (let i = 0; i < 24 * 8 + 2; i++) {
    if (istFaellig(e, s)) return s;
    s = new Date(s.getTime() + STUNDE_MS);
  }
  return null;
}

/** „So, 21.12., 11:00“ (Berliner Zeit). */
export function slotText(d: Date): string {
  const b = berlin(d);
  return `${WOCHENTAGE_KURZ[b.wochentag - 1]}, ${String(b.tag).padStart(2, "0")}.${String(b.monat).padStart(2, "0")}., ${String(b.stunde).padStart(2, "0")}:00`;
}

/** Kurzbeschreibung einer Einstellung: „So · 11:00“, „Mo, Fr · 07:00“, „aus“. */
export function einstellungText(e: GerdaMailEinstellung): string {
  if (!e.aktiv) return "aus";
  return `${e.wochentage.map((t) => WOCHENTAGE_KURZ[t - 1]).join(", ")} · ${String(e.stunde).padStart(2, "0")}:00`;
}

/** ISO-Kalenderwoche eines Datums (in Berliner Ortszeit). */
export function kalenderwoche(d: Date): number {
  const b = berlin(d);
  const t = new Date(Date.UTC(b.jahr, b.monat - 1, b.tag));
  const tagNr = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - tagNr);
  const jahresStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - jahresStart.getTime()) / 86_400_000 + 1) / 7);
}

import type { Arbeitszeit } from "./typen.ts";

export const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
export const WOCHENTAGE_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;

/** „HH:MM“ → Minuten seit Mitternacht, sonst null. */
export function minuten(zeit: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(zeit);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 510 → „8,5 Std.“ */
export function stundenText(min: number): string {
  return `${(min / 60).toLocaleString("de-DE", { maximumFractionDigits: 2 })} Std.`;
}

/** 1 = Montag … 7 = Sonntag, unabhängig von der Zeitzone des Rechners. */
export function wochentagVon(datum: string): number {
  return new Date(`${datum}T00:00:00Z`).getUTCDay() || 7;
}

/**
 * Der am Datum gültige Satz: der jüngste eigene Satz der Person, sonst der jüngste Standard.
 * Ein eigener Satz gilt auch dann weiter, wenn später ein neuer Standard kommt. Nichts gültig → leer.
 */
export function gueltigerSatz(alle: readonly Arbeitszeit[], employeeId: string, datum: string): Arbeitszeit[] {
  for (const wer of [employeeId, null]) {
    const passend = alle.filter((z) => z.employeeId === wer && z.gueltigAb <= datum);
    if (passend.length === 0) continue;
    const ab = passend.reduce((max, z) => (z.gueltigAb > max ? z.gueltigAb : max), "");
    return passend.filter((z) => z.gueltigAb === ab).sort((a, b) => a.wochentag - b.wochentag);
  }
  return [];
}

/** Nettominuten laut Arbeitszeit (ohne Feiertage und Abwesenheit). Freier Wochentag = 0. */
export function nettoMinuten(alle: readonly Arbeitszeit[], employeeId: string, datum: string): number {
  const tag = wochentagVon(datum);
  return gueltigerSatz(alle, employeeId, datum).find((z) => z.wochentag === tag)?.nettoMin ?? 0;
}

export type ArbeitszeitSatz = { employeeId: string | null; gueltigAb: string; tage: Arbeitszeit[] };

/** Zeilen zu Sätzen zusammenfassen, je Person nach Datum sortiert. */
export function saetze(alle: readonly Arbeitszeit[]): ArbeitszeitSatz[] {
  const map = new Map<string, ArbeitszeitSatz>();
  for (const z of alle) {
    const k = `${z.employeeId ?? ""}|${z.gueltigAb}`;
    const s = map.get(k) ?? { employeeId: z.employeeId, gueltigAb: z.gueltigAb, tage: [] };
    s.tage.push(z);
    map.set(k, s);
  }
  const liste = [...map.values()];
  for (const s of liste) s.tage.sort((a, b) => a.wochentag - b.wochentag);
  return liste.sort((a, b) => a.gueltigAb.localeCompare(b.gueltigAb));
}

export type TagEingabe = { wochentag: number; von: string; bis: string; pauseAb: string; pauseMin: string };
export type TagZeile = { wochentag: number; von: string; bis: string; pause_ab: string | null; pause_min: number };

/** Formularwerte prüfen. Tage ohne Beginn und Ende sind frei. Fehler als Text für den Nutzer. */
export function pruefeTage(eingaben: readonly TagEingabe[]): { tage: TagZeile[] } | { fehler: string } {
  const tage: TagZeile[] = [];
  for (const e of eingaben) {
    if (!e.von && !e.bis) continue;
    const tag = WOCHENTAGE[e.wochentag - 1];
    const von = minuten(e.von);
    const bis = minuten(e.bis);
    if (von === null || bis === null) return { fehler: `${tag}: Bitte Beginn und Ende angeben.` };
    if (bis <= von) return { fehler: `${tag}: Das Ende liegt vor dem Beginn.` };
    const pause = e.pauseMin.trim() === "" ? 0 : Number(e.pauseMin);
    if (!Number.isInteger(pause) || pause < 0) return { fehler: `${tag}: Die Pause bitte in ganzen Minuten angeben.` };
    if (pause >= bis - von) return { fehler: `${tag}: Die Pause ist länger als die Arbeitszeit.` };
    if (pause > 0) {
      const ab = minuten(e.pauseAb);
      if (ab === null) return { fehler: `${tag}: Bitte den Beginn der Pause angeben.` };
      if (ab < von || ab + pause > bis) return { fehler: `${tag}: Die Pause liegt außerhalb der Arbeitszeit.` };
    }
    tage.push({ wochentag: e.wochentag, von: e.von, bis: e.bis, pause_ab: pause > 0 ? e.pauseAb : null, pause_min: pause });
  }
  return tage.length > 0 ? { tage } : { fehler: "Bitte mindestens einen Arbeitstag angeben." };
}

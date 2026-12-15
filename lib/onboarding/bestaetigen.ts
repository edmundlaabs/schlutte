/**
 * lib/onboarding/bestaetigen.ts
 * Kern der Bestätigungs-Actions, ohne Server-Abhängigkeiten (testbar mit injizierter DB).
 * Die Version setzt immer der Server (REGELN_VERSION), die employee_id kommt immer aus dem
 * Server-Kontext; eine abweichende id vom Aufrufer wird abgelehnt. Doppelte Bestätigung = ok.
 */

import { REGELN_VERSION } from "./regeln.ts";
import type { BestaetigungsTeil } from "./typen.ts";

export type BestaetigungsZeile = { employee_id: string; teil: BestaetigungsTeil; version: string };

export interface BestaetigungsDb {
  insert(zeile: BestaetigungsZeile): PromiseLike<{ error: { code?: string | null; message?: string | null } | null }>;
}

export type BestaetigungsErgebnis = { ok: true; neu: boolean } | { ok: false; fehler: string };

const TEILE: readonly BestaetigungsTeil[] = ["regeln", "abschluss", "neuerung"];

export async function bestaetige(
  db: BestaetigungsDb,
  eigeneEmployeeId: string | null | undefined,
  teil: BestaetigungsTeil,
  angefragteEmployeeId?: string | null
): Promise<BestaetigungsErgebnis> {
  if (!eigeneEmployeeId) return { ok: false, fehler: "Kein Mitarbeiter-Datensatz zu dieser Anmeldung." };
  if (angefragteEmployeeId && angefragteEmployeeId !== eigeneEmployeeId) {
    return { ok: false, fehler: "Bestätigen geht nur für dich selbst." };
  }
  if (!TEILE.includes(teil)) return { ok: false, fehler: "Unbekannter Teil." };

  const { error } = await db.insert({ employee_id: eigeneEmployeeId, teil, version: REGELN_VERSION });
  if (!error) return { ok: true, neu: true };
  // 23505 = unique_violation: schon bestätigt – kein Fehler.
  if (error.code === "23505") return { ok: true, neu: false };
  return { ok: false, fehler: error.message || "Bestätigung konnte nicht gespeichert werden." };
}

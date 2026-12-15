import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { BestaetigungsDb } from "@/lib/onboarding/bestaetigen";
import type { Bestaetigung, BestaetigungsTeil } from "@/lib/onboarding/typen";

/**
 * Datenzugriff Onboarding (Tabelle onboarding_bestaetigungen, Migration 20261217_onboarding.sql).
 * Fehlt die Tabelle oder schlägt die Abfrage fehl, gilt `verfuegbar: false` – Aufrufer sperren dann
 * niemanden (lieber offen als alle aussperren).
 */

type DbFehler = { code?: string | null; message?: string | null } | null | undefined;

/** Tabelle fehlt (Migration noch nicht gelaufen): 42P01 bzw. PGRST205 „schema cache“. */
export function istTabelleFehlt(error: DbFehler): boolean {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (message.includes("onboarding_bestaetigungen") && (message.includes("does not exist") || message.includes("schema cache")))
  );
}

type Zeile = { employee_id: string; teil: BestaetigungsTeil; version: string; bestaetigt_at: string };

const toBestaetigung = (z: Zeile): Bestaetigung => ({ teil: z.teil, version: z.version, bestaetigt_at: z.bestaetigt_at });

export type EigeneBestaetigungen = { verfuegbar: boolean; liste: Bestaetigung[] };

/** Bestätigungen eines Mitarbeiters (RLS: nur eigene, Admin/CEO alle). */
export async function ladeBestaetigungen(employeeId: string | null | undefined): Promise<EigeneBestaetigungen> {
  if (!employeeId) return { verfuegbar: false, liste: [] };
  try {
    const db = await createClient();
    const { data, error } = await db
      .from("onboarding_bestaetigungen")
      .select("employee_id, teil, version, bestaetigt_at")
      .eq("employee_id", employeeId)
      .order("bestaetigt_at", { ascending: true });
    if (error) {
      if (!istTabelleFehlt(error)) console.error("Onboarding-Bestätigungen konnten nicht geladen werden:", error.message);
      return { verfuegbar: false, liste: [] };
    }
    return { verfuegbar: true, liste: ((data as Zeile[] | null) ?? []).map(toBestaetigung) };
  } catch (e) {
    console.error("Onboarding-Bestätigungen konnten nicht geladen werden:", e);
    return { verfuegbar: false, liste: [] };
  }
}

export type AlleBestaetigungen = { verfuegbar: boolean; jeMitarbeiter: Map<string, Bestaetigung[]> };

/** Alle Bestätigungen (nur Admin/CEO sehen per RLS alle Zeilen) – für die Mitarbeiterliste. */
export async function ladeAlleBestaetigungen(): Promise<AlleBestaetigungen> {
  const jeMitarbeiter = new Map<string, Bestaetigung[]>();
  try {
    const db = await createClient();
    const { data, error } = await db
      .from("onboarding_bestaetigungen")
      .select("employee_id, teil, version, bestaetigt_at")
      .order("bestaetigt_at", { ascending: true });
    if (error) {
      if (!istTabelleFehlt(error)) console.error("Onboarding-Bestätigungen konnten nicht geladen werden:", error.message);
      return { verfuegbar: false, jeMitarbeiter };
    }
    for (const z of (data as Zeile[] | null) ?? []) {
      const liste = jeMitarbeiter.get(z.employee_id) ?? [];
      liste.push(toBestaetigung(z));
      jeMitarbeiter.set(z.employee_id, liste);
    }
    return { verfuegbar: true, jeMitarbeiter };
  } catch (e) {
    console.error("Onboarding-Bestätigungen konnten nicht geladen werden:", e);
    return { verfuegbar: false, jeMitarbeiter };
  }
}

/** DB-Adapter für lib/onboarding/bestaetigen.ts (Sitzung des Nutzers, RLS greift). */
export async function bestaetigungsDb(): Promise<BestaetigungsDb> {
  const db = await createClient();
  return {
    insert: (zeile) => db.from("onboarding_bestaetigungen").insert(zeile),
  };
}

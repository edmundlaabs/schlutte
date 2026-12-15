"use server";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/roles";
import { bestaetige } from "@/lib/onboarding/bestaetigen";
import { regelnBestaetigt } from "@/lib/onboarding";
import { bestaetigungsDb, ladeBestaetigungen } from "@/lib/data/onboarding";
import { APP_VERSION } from "@/lib/version";

type Ergebnis = { ok: boolean; fehler?: string };

/**
 * Server Actions des Onboardings. Version (REGELN_VERSION) und employee_id setzt immer der Server
 * (lib/onboarding/bestaetigen.ts); der Client übergibt nichts. RLS erlaubt nur eigene Zeilen.
 */

async function eigeneId(): Promise<string | null> {
  const ctx = await requireUser();
  return ctx.employee?.id ?? null;
}

/** Kapitel 1/2: „Ich habe die Regeln gelesen und verstanden“. */
export async function bestaetigeRegelnAction(): Promise<Ergebnis> {
  try {
    const r = await bestaetige(await bestaetigungsDb(), await eigeneId(), "regeln");
    return r.ok ? { ok: true } : { ok: false, fehler: r.fehler };
  } catch (e) {
    console.error("Onboarding: Regeln bestätigen fehlgeschlagen:", e);
    return { ok: false, fehler: "Bestätigung konnte nicht gespeichert werden. Bitte erneut versuchen." };
  }
}

/** Abschlussfolie: Onboarding beendet, Schlutte frei. Markiert die aktuelle App-Version als gesehen. */
export async function schliesseOnboardingAbAction(): Promise<Ergebnis> {
  try {
    const id = await eigeneId();
    const { liste } = await ladeBestaetigungen(id);
    if (!regelnBestaetigt(liste)) return { ok: false, fehler: "Bitte zuerst die Regeln bestätigen." };
    const r = await bestaetige(await bestaetigungsDb(), id, "abschluss");
    if (!r.ok) return { ok: false, fehler: r.fehler };
    // Neue Mitarbeiter sollen kein altes Release-Popup bekommen.
    const db = await createClient();
    const { error } = await db.rpc("mark_release_seen", { version: APP_VERSION });
    if (error) console.error("Onboarding: Release-Version konnte nicht gesetzt werden:", error.message);
    return { ok: true };
  } catch (e) {
    console.error("Onboarding: Abschluss fehlgeschlagen:", e);
    return { ok: false, fehler: "Abschluss konnte nicht gespeichert werden. Bitte erneut versuchen." };
  }
}

/** Neuerungen-Popup: „Gesehen“. */
export async function neuerungGesehenAction(): Promise<Ergebnis> {
  try {
    const r = await bestaetige(await bestaetigungsDb(), await eigeneId(), "neuerung");
    return r.ok ? { ok: true } : { ok: false, fehler: r.fehler };
  } catch (e) {
    console.error("Onboarding: Neuerung gesehen fehlgeschlagen:", e);
    return { ok: false, fehler: "Konnte nicht gespeichert werden." };
  }
}

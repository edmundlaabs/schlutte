/**
 * lib/onboarding/regeln.ts
 * Grundregeln (Leitfaden Kapitel 1,1) und Qualität (Kapitel 5) für alle Mitarbeiter.
 * Regeln ändern: Text hier anpassen, REGELN_VERSION erhöhen, Eintrag in REGELN_NEUERUNGEN (docs/ONBOARDING.md).
 */

import type { RegelNeuerung } from "./typen.ts";

/** Stand der Regeln (sortierbar, JJJJ-MM bzw. JJJJ-MM-N). Wird bei jeder Bestätigung gespeichert. */
export const REGELN_VERSION = "2026-12";

/** Neuerungen gegenüber älteren Ständen, neueste zuerst. Anfangs leer. */
export const REGELN_NEUERUNGEN: RegelNeuerung[] = [];

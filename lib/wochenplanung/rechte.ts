import type { Planungsrolle } from "./typen.ts";

/**
 * Wer darf was in der Wochenplanung. Die Planungsrolle gilt unabhängig von CEO/Admin.
 * Muss zu den Regeln der Migration 20261223_wochenplanung_grundlage.sql passen; die Datenbank entscheidet.
 */
export type PlanRecht = { rolle: Planungsrolle | null; istAdmin: boolean };

const hat = (r: PlanRecht, ...rollen: Planungsrolle[]) => r.rolle !== null && rollen.includes(r.rolle);

/** Nur CEO/Admin, auch ohne Planungsrolle. */
export const darfRollenVergeben = (r: PlanRecht) => r.istAdmin;
export const darfArbeitszeitenAendern = (r: PlanRecht) => r.istAdmin;

/** Personen einplanen, Arbeitsgänge, Maschinen, Qualifikationen. */
export const darfEinstellungenAendern = (r: PlanRecht) => hat(r, "leitung");
export const siehtPlanEinstellungen = (r: PlanRecht) => hat(r, "leitung", "vertretung", "av", "gf");
export const siehtQualifikationen = siehtPlanEinstellungen;
export const siehtEinstellungen = (r: PlanRecht) => r.istAdmin || siehtPlanEinstellungen(r);

// Ab Schritt 3 bis 5 genutzt:
export const darfVerteilen = (r: PlanRecht) => hat(r, "leitung", "vertretung", "av", "gf");
/** Woche freigeben und Tagesabschluss. */
export const darfFreigeben = (r: PlanRecht) => hat(r, "leitung", "vertretung");
/** Geplante Stunden je Arbeitsgang. */
export const darfSollzeitenAendern = (r: PlanRecht) => hat(r, "leitung", "vertretung", "av");
/** Planzeiten je Person auswerten. */
export const darfPersonenAuswerten = (r: PlanRecht) => hat(r, "leitung", "gf");

/**
 * lib/onboarding/index.ts
 * Register des Pflicht-Onboardings: welche Kapitel und Folien jemand sieht und ob er gesperrt ist.
 * Reine Funktionen ohne Server-Abhängigkeiten (Tests: lib/onboarding/*.test.ts).
 */

import { APPS, type AppKey } from "../apps.ts";
import type { AppRole } from "../auth/app-role.ts";
import { ALLE_BEREICH_THEMEN, BEREICHE } from "./bereiche.ts";
import { PHILOSOPHIE_FOLIEN, SPIRIT_FOLIE } from "./firma.ts";
import { BESTAETIGUNG_FOLIE, GRUNDREGELN_FOLIEN, QUALITAET_FOLIEN, REGELN_NEUERUNGEN, REGELN_VERSION } from "./regeln.ts";
import { ABSCHLUSS_FOLIE, APP_FOLIEN, GRUNDLAGEN_FOLIEN } from "./schlutte.ts";
import {
  BEREICH_KEYS,
  type Abschnitt,
  type Bereich,
  type Bestaetigung,
  type Kapitel,
  type OnboardingFolie,
  type OnboardingStatus,
  type RegelNeuerung,
} from "./typen.ts";

export { REGELN_VERSION, REGELN_NEUERUNGEN };

/** Live-Apps mit Onboarding-Folien, gefiltert auf die freigeschalteten, in Register-Reihenfolge. */
export function appsMitFolien(apps: readonly AppKey[]): AppKey[] {
  const frei = new Set(apps);
  return APPS.filter((a) => a.live && frei.has(a.key) && (APP_FOLIEN[a.key]?.length ?? 0) > 0).map((a) => a.key);
}

// ─── Themen je Mitarbeiter (ab Kapitel 2) ─────────────────────────────────────
// Kapitel 1 (Intro bis Grundregeln und Qualität) ist für alle gleich. Ab Kapitel 2 lässt sich je Mitarbeiter
// festlegen, welche Themen vorkommen (employees.onboarding_themen). null = automatisch: Themen der angehakten
// Bereiche und Folien der freigeschalteten Apps. Die Schlutte-Grundlagen kommen immer.

/** Präfix der App-Themen, z. B. „app.werkstatt“. */
const APP_PRAEFIX = "app.";

export type OnboardingThema = { id: string; titel: string; gruppe: string };

/** Alle wählbaren Themen in Anzeige-Reihenfolge: Bereichsthemen, dann Apps mit Onboarding-Folien. */
export function waehlbareThemen(): OnboardingThema[] {
  return [
    ...ALLE_BEREICH_THEMEN.map((t) => ({ id: t.id, titel: t.titel, gruppe: BEREICHE[t.bereich].titel })),
    ...APPS.filter((a) => a.live && (APP_FOLIEN[a.key]?.length ?? 0) > 0).map((a) => ({
      id: `${APP_PRAEFIX}${a.key}`,
      titel: a.title,
      gruppe: "Die Schlutte · Apps",
    })),
  ];
}

/** Unbekannte IDs verwerfen, Dubletten entfernen, Register-Reihenfolge. null bleibt null (= automatisch). */
export function parseThemen(value: unknown): string[] | null {
  if (value == null) return null;
  if (!Array.isArray(value)) return null;
  const gesetzt = new Set(value.filter((v): v is string => typeof v === "string"));
  return waehlbareThemen().map((t) => t.id).filter((id) => gesetzt.has(id));
}

/** Was „automatisch“ bedeutet: Themen der Bereiche plus freigeschaltete Apps mit Folien. */
export function automatischeThemen({ bereiche, apps }: { bereiche: readonly Bereich[]; apps: readonly AppKey[] }): string[] {
  const b = new Set(bereiche);
  return [
    ...ALLE_BEREICH_THEMEN.filter((t) => b.has(t.bereich)).map((t) => t.id),
    ...appsMitFolien(apps).map((k) => `${APP_PRAEFIX}${k}`),
  ];
}

/** Gültige Auswahl: eigene Liste, sonst automatisch. */
export function gewaehlteThemen({
  bereiche,
  apps,
  themen,
}: {
  bereiche: readonly Bereich[];
  apps: readonly AppKey[];
  themen?: readonly string[] | null;
}): Set<string> {
  return new Set(themen == null ? automatischeThemen({ bereiche, apps }) : (parseThemen(themen) ?? []));
}

function schlutteFolien(auswahl: Set<string>): OnboardingFolie[] {
  const apps = APPS.filter((a) => a.live && auswahl.has(`${APP_PRAEFIX}${a.key}`)).flatMap((a) => APP_FOLIEN[a.key] ?? []);
  return [...GRUNDLAGEN_FOLIEN, ...apps];
}

function bereichFolien(auswahl: Set<string>): OnboardingFolie[] {
  return ALLE_BEREICH_THEMEN.filter((t) => auswahl.has(t.id)).flatMap((t) => t.folien);
}

/**
 * Kapitel des Pflichtdurchlaufs. Ohne Bereich entfällt Kapitel 2, die Bestätigung hängt dann an Kapitel 1.
 * `pflicht: false` (Konto, Wiederholen) lässt Bestätigung und Abschlussfolie weg.
 */
export function onboardingFuer({
  bereiche,
  apps,
  themen,
  pflicht = true,
}: {
  bereiche: readonly Bereich[];
  apps: readonly AppKey[];
  /** Eigene Themenauswahl (employees.onboarding_themen); null/undefined = automatisch. */
  themen?: readonly string[] | null;
  pflicht?: boolean;
}): Kapitel[] {
  const auswahl = gewaehlteThemen({ bereiche, apps, themen });
  const alle: OnboardingFolie[] = [SPIRIT_FOLIE, ...PHILOSOPHIE_FOLIEN, ...GRUNDREGELN_FOLIEN, ...QUALITAET_FOLIEN];
  const bereich = bereichFolien(auswahl);
  const kapitel: Kapitel[] = [{ id: "alle", titel: "Für alle", folien: alle }];
  if (bereich.length > 0) kapitel.push({ id: "bereich", titel: "Mein Bereich", folien: bereich });
  if (pflicht) kapitel[kapitel.length - 1].folien = [...kapitel[kapitel.length - 1].folien, BESTAETIGUNG_FOLIE];
  kapitel.push({
    id: "schlutte",
    titel: "Die Schlutte",
    folien: pflicht ? [...schlutteFolien(auswahl), ABSCHLUSS_FOLIE] : schlutteFolien(auswahl),
  });
  return kapitel;
}

/** Abschnitte zum erneuten Ansehen im Konto. `alleBereiche` (Admin/CEO) zeigt jeden Bereich. */
export function kontoAbschnitte({
  bereiche,
  apps,
  themen,
  alleBereiche = false,
}: {
  bereiche: readonly Bereich[];
  apps: readonly AppKey[];
  themen?: readonly string[] | null;
  alleBereiche?: boolean;
}): Abschnitt[] {
  // Admin/CEO: alles; sonst nur die eigenen Themen
  const auswahl = alleBereiche
    ? new Set(waehlbareThemen().filter((t) => !t.id.startsWith(APP_PRAEFIX) || appsMitFolien(apps).some((k) => `${APP_PRAEFIX}${k}` === t.id)).map((t) => t.id))
    : gewaehlteThemen({ bereiche, apps, themen });
  const sichtbar = BEREICH_KEYS.map((b) => ({ b, themen: BEREICHE[b].themen.filter((t) => auswahl.has(t.id)) })).filter((x) => x.themen.length > 0);
  return [
    { id: "intro", titel: "Grabner Spirit", beschreibung: "Das Intro", folien: [SPIRIT_FOLIE] },
    { id: "firma", titel: "Firma und Philosophie", beschreibung: "Wofür wir stehen", folien: PHILOSOPHIE_FOLIEN },
    {
      id: "grundregeln",
      titel: "Grundregeln und Qualität",
      beschreibung: "Gilt für alle",
      folien: [...GRUNDREGELN_FOLIEN, ...QUALITAET_FOLIEN],
    },
    ...sichtbar.map(({ b, themen: t }) => ({
      id: `bereich-${b}`,
      titel: `Bereich ${BEREICHE[b].titel}`,
      beschreibung: t.map((x) => x.titel).join(" · "),
      folien: t.flatMap((x) => x.folien),
    })),
    { id: "schlutte", titel: "Die Schlutte", beschreibung: "Grundlagen und deine Apps", folien: schlutteFolien(auswahl) },
  ];
}

function neuesteVersion(bestaetigungen: readonly Bestaetigung[], teile: readonly Bestaetigung["teil"][]): string | null {
  let max: string | null = null;
  for (const b of bestaetigungen) if (teile.includes(b.teil) && (max === null || b.version > max)) max = b.version;
  return max;
}

/**
 * Status für Login und Sperre.
 * - Admin/CEO: immer „frei“.
 * - Kein Abschluss: „pflicht“ (Schlutte gesperrt, Umleitung auf /willkommen).
 * - Regeln mit älterer Version bestätigt und für die aktuelle Version noch nicht „gesehen“: „neuerung“ (Popup, keine Sperre).
 */
export function onboardingStatus({
  role,
  freigeschaltet,
  bestaetigungen,
  aktuelleVersion = REGELN_VERSION,
}: {
  role: AppRole;
  /** Häkchen „Onboarding freigeschaltet“ am Mitarbeiter (employees.onboarding_aktiv). */
  freigeschaltet: boolean;
  bestaetigungen: readonly Bestaetigung[];
  aktuelleVersion?: string;
}): OnboardingStatus {
  if (role === "ceo" || role === "admin") return "frei";
  if (!freigeschaltet) return "aus";
  if (!bestaetigungen.some((b) => b.teil === "abschluss")) return "pflicht";
  const bestaetigt = neuesteVersion(bestaetigungen, ["regeln", "abschluss"]);
  if (bestaetigt !== null && bestaetigt < aktuelleVersion) {
    const gesehen = bestaetigungen.some((b) => b.teil === "neuerung" && b.version === aktuelleVersion);
    if (!gesehen) return "neuerung";
  }
  return "frei";
}

/** Wurde Kapitel 1/2 schon bestätigt (Regeln der aktuellen Version), fehlt nur noch der Abschluss? */
export function regelnBestaetigt(bestaetigungen: readonly Bestaetigung[], aktuelleVersion = REGELN_VERSION): boolean {
  return bestaetigungen.some((b) => b.teil === "regeln" && b.version === aktuelleVersion);
}

/** Neuerungen, die jemand mit dem Stand `seit` noch nicht kennt (neueste zuerst). */
export function neuerungenSeit(seit: string | null, liste: readonly RegelNeuerung[] = REGELN_NEUERUNGEN): RegelNeuerung[] {
  return liste.filter((n) => seit === null || n.version > seit);
}

/** Zuletzt bestätigte Regel-Version (für das Neuerungen-Popup). */
export function bestaetigteVersion(bestaetigungen: readonly Bestaetigung[]): string | null {
  return neuesteVersion(bestaetigungen, ["regeln", "abschluss"]);
}

/**
 * Sperre im (app)-Layout: nur Rolle „mitarbeiter“ mit Datensatz und Status „pflicht“.
 * Ist die Tabelle nicht verfügbar (Migration fehlt, DB-Fehler), sperrt sie niemanden.
 */
/** Darf die Person das Onboarding sehen (Konto, Avatar-Menü)? CEO/Admin immer, Mitarbeiter nur mit Häkchen. */
export function hatOnboarding(role: AppRole, freigeschaltet: boolean | undefined): boolean {
  return role === "ceo" || role === "admin" || freigeschaltet === true;
}

export function mussZumOnboarding({
  role,
  hatMitarbeiter,
  verfuegbar,
  status,
}: {
  role: AppRole;
  hatMitarbeiter: boolean;
  verfuegbar: boolean;
  status: OnboardingStatus;
}): boolean {
  return role === "mitarbeiter" && hatMitarbeiter && verfuegbar && status === "pflicht";
}

export type AdminOnboardingAnzeige = {
  /** „offen“ / „abgeschlossen“ (mit Datum) / „neuerung“; null = keine Anzeige (Admin/CEO, Migration fehlt). */
  chip: "aus" | "offen" | "abgeschlossen" | "neuerung" | null;
  /** ISO-Zeitpunkt des Abschlusses (für „Onboarding TT.MM.JJJJ“). */
  abgeschlossenAm?: string;
  /** Aktiver Mitarbeiter ohne Bereich → Hinweis „Bereich fehlt“. */
  bereichFehlt: boolean;
};

/** Chips der Mitarbeiterliste (Admin). */
export function adminOnboardingAnzeige({
  role,
  aktiv,
  freigeschaltet,
  bereiche,
  themen,
  bestaetigungen,
  verfuegbar,
  aktuelleVersion = REGELN_VERSION,
}: {
  role: AppRole;
  aktiv: boolean;
  freigeschaltet: boolean;
  bereiche: readonly Bereich[] | undefined;
  /** Eigene Themen; gesetzt → „Bereich fehlt“ entfällt (die Auswahl ersetzt die Bereiche). */
  themen?: readonly string[] | null;
  bestaetigungen: readonly Bestaetigung[];
  verfuegbar: boolean;
  aktuelleVersion?: string;
}): AdminOnboardingAnzeige {
  const istMitarbeiter = role === "mitarbeiter";
  // Nur relevant, wenn das Onboarding für die Person freigeschaltet ist.
  const bereichFehlt =
    istMitarbeiter && freigeschaltet && aktiv && themen == null && bereiche !== undefined && bereiche.length === 0;
  if (!verfuegbar || !istMitarbeiter) return { chip: null, bereichFehlt };
  const status = onboardingStatus({ role, freigeschaltet, bestaetigungen, aktuelleVersion });
  if (status === "aus") return { chip: "aus", bereichFehlt };
  if (status === "pflicht") return { chip: "offen", bereichFehlt };
  if (status === "neuerung") return { chip: "neuerung", bereichFehlt };
  const abschluss = bestaetigungen.filter((b) => b.teil === "abschluss").map((b) => b.bestaetigt_at).sort()[0];
  return { chip: "abgeschlossen", abgeschlossenAm: abschluss, bereichFehlt };
}

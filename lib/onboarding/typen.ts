/**
 * lib/onboarding/typen.ts
 * Typen des Onboarding-Registers. Reine Daten, ohne Server-Abhängigkeiten
 * (auch in Client-Komponenten und in `node --test` nutzbar).
 *
 * Die Folienarten der NEWS-Präsentationen (lib/news/praesentationen.ts) werden
 * unverändert wiederverwendet und hier nur erweitert.
 */

import type { Folie } from "../news/praesentationen.ts";

/** Arbeitsbereiche (employees.bereiche). Reihenfolge = Anzeige-Reihenfolge. */
export const BEREICH_KEYS = ["buero", "vertrieb", "werkstatt", "montage"] as const;
export type Bereich = (typeof BEREICH_KEYS)[number];

export const BEREICH_TITEL: Record<Bereich, string> = {
  buero: "Büro",
  vertrieb: "Vertrieb",
  werkstatt: "Werkstatt",
  montage: "Montage",
};

export function istBereich(value: unknown): value is Bereich {
  return typeof value === "string" && (BEREICH_KEYS as readonly string[]).includes(value);
}

/** Unbekannte Werte verwerfen, Dubletten entfernen, feste Reihenfolge. */
export function parseBereiche(value: unknown): Bereich[] {
  if (!Array.isArray(value)) return [];
  const gesetzt = new Set(value.filter(istBereich));
  return BEREICH_KEYS.filter((b) => gesetzt.has(b));
}

/** Do's und Don'ts: zwei Spalten, je höchstens 6 Punkte; eine Spalte darf leer sein. */
export type DosDontsFolie = {
  art: "dos-donts";
  eyebrow: string;
  titel: string;
  dos: string[];
  donts: string[];
  /** Kurzer Hinweis unter dem Titel (z. B. „gilt für Werk 1 und Werk 2“). */
  untertitel?: string;
};

/** Intro „Grabner Spirit“ (Canvas-Animation). */
export type SpiritFolie = {
  art: "spirit";
  eyebrow: string;
  titel: string;
  werte: string[];
};

/** Philosophie (Kapitel 1): dunkle Folie mit Zeitstrahl über die vier Punkte und einem animierten Motiv. */
export type PhilosophieMotiv = "interior" | "innovation" | "team" | "generationen";
export type PhilosophieFolie = {
  art: "philosophie";
  /** Kurzname im Zeitstrahl, z. B. „Interior“. */
  kurz: string;
  motiv: PhilosophieMotiv;
  eyebrow: string;
  titel: string;
  lead: string;
};

/** Bestätigung am Ende der Regeln (wird nur im Pflichtdurchlauf angezeigt). */
export type BestaetigungFolie = {
  art: "bestaetigung";
  titel: string;
  hinweis: string;
  checkbox: string;
  button: string;
};

/** Abschluss am Ende von Kapitel 3 → Startseite. */
export type AbschlussFolie = {
  art: "abschluss";
  eyebrow: string;
  titel: string;
  lead: string;
  button: string;
};

export type OnboardingFolie = Folie | DosDontsFolie | SpiritFolie | PhilosophieFolie | BestaetigungFolie | AbschlussFolie;

/** Kapitel des Pflichtdurchlaufs: 1 Für alle, 2 Mein Bereich, 3 Die Schlutte. */
export type KapitelId = "alle" | "bereich" | "schlutte";

export type Kapitel = {
  id: KapitelId;
  /** Anzeige, z. B. „Für alle“. */
  titel: string;
  folien: OnboardingFolie[];
};

/** Abschnitte zum erneuten Ansehen im Konto (ohne Bestätigung). */
export type Abschnitt = { id: string; titel: string; beschreibung: string; folien: OnboardingFolie[] };

/** Teile einer Bestätigung (onboarding_bestaetigungen.teil). */
export type BestaetigungsTeil = "regeln" | "abschluss" | "neuerung";

export type Bestaetigung = {
  teil: BestaetigungsTeil;
  version: string;
  /** ISO-Zeitstempel. */
  bestaetigt_at: string;
};

/** „aus“ = Mitarbeiter, für den das Onboarding (noch) nicht freigeschaltet ist. */
export type OnboardingStatus = "frei" | "pflicht" | "neuerung" | "aus";

export type RegelNeuerung = { version: string; datum: string; punkte: string[] };

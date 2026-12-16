"use client";

import { createContext, useContext } from "react";
import { istSprache, type Sprache } from "@/lib/onboarding/englisch";

/** Oberflächentexte des Onboarding-Viewers je Sprache (Folieninhalte: lib/onboarding/englisch.ts). */
export const OBERFLAECHE = {
  de: {
    kapitel: (i: number, n: number, titel: string) => `Kapitel ${i} von ${n} · ${titel}`,
    folie: (i: number, n: number) => `Folie ${i} von ${n}`,
    schliessen: "Schließen",
    zurueck: "Zurück",
    vorherige: "Vorherige Folie",
    weiter: "Weiter",
    naechste: "Nächste Folie",
    weiterGesperrt: "Weiter – erst bestätigen",
    fertig: "Fertig",
    beastAn: "Beast Mode an",
    beastHinweis: "zum Starten nach rechts schieben",
    intro: "Intro",
    ueberspringen: "Überspringen",
    nochmal: "Nochmal",
    philosophie: "Philosophie",
    speichern: "Speichern …",
    moment: "Einen Moment …",
    bestaetigenNicht: "Bestätigen ist hier nicht möglich.",
    fehlerBestaetigung: "Bestätigung konnte nicht gespeichert werden. Bitte erneut versuchen.",
    fehlerAbschluss: "Abschluss konnte nicht gespeichert werden. Bitte erneut versuchen.",
    keineVerbindung: "Keine Verbindung. Bitte erneut versuchen.",
    willkommen: "Willkommen",
    gruss: "Herzlich Willkommen,",
    schoen: "Schön, dass du da bist.",
    los: "Zu deinem Onboarding",
    sprache: "Sprache",
  },
  en: {
    kapitel: (i: number, n: number, titel: string) => `Chapter ${i} of ${n} · ${titel}`,
    folie: (i: number, n: number) => `Slide ${i} of ${n}`,
    schliessen: "Close",
    zurueck: "Back",
    vorherige: "Previous slide",
    weiter: "Next",
    naechste: "Next slide",
    weiterGesperrt: "Next – confirm first",
    fertig: "Done",
    beastAn: "Beast mode on",
    beastHinweis: "slide right to start",
    intro: "Intro",
    ueberspringen: "Skip",
    nochmal: "Replay",
    philosophie: "Philosophy",
    speichern: "Saving …",
    moment: "One moment …",
    bestaetigenNicht: "Confirming is not possible here.",
    fehlerBestaetigung: "Your confirmation could not be saved. Please try again.",
    fehlerAbschluss: "Completion could not be saved. Please try again.",
    keineVerbindung: "No connection. Please try again.",
    willkommen: "Welcome",
    gruss: "A warm welcome,",
    schoen: "Great to have you here.",
    los: "Start your onboarding",
    sprache: "Language",
  },
} satisfies Record<Sprache, Record<string, unknown>>;

export type Oberflaeche = (typeof OBERFLAECHE)["de"];

export const SpracheKontext = createContext<Sprache>("de");

export function useOberflaeche(): Oberflaeche {
  return OBERFLAECHE[useContext(SpracheKontext)];
}

const SCHLUESSEL = "schlutte.onboarding.sprache";

/** Gewählte Sprache dieses Geräts (Standard Deutsch). */
export function leseSprache(): Sprache {
  try {
    const wert = window.localStorage.getItem(SCHLUESSEL);
    return istSprache(wert) ? wert : "de";
  } catch {
    return "de";
  }
}

export function merkeSprache(sprache: Sprache) {
  try {
    window.localStorage.setItem(SCHLUESSEL, sprache);
  } catch {
    /* egal */
  }
}

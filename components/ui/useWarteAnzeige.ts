"use client";

import { useEffect, useRef } from "react";
import { starteVorgang } from "@/lib/fortschritt";

/**
 * Zeigt die globale Fortschrittsanzeige, solange `aktiv` wahr ist (z. B. `pending` aus useTransition bei Server-Aktionen).
 * Ohne echte Zwischenstände kriecht der Prozentwert langsam und springt beim Ende auf 100 %.
 */
export function useWarteAnzeige(aktiv: boolean, titel: string, dauerMs = 3000) {
  const text = useRef(titel);
  useEffect(() => {
    text.current = titel;
  }, [titel]);
  useEffect(() => {
    if (!aktiv) return;
    const v = starteVorgang(text.current, { dauerMs });
    return () => v.fertig();
  }, [aktiv, dauerMs]);
}

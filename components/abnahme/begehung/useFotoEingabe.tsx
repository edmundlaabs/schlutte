"use client";

import { useRef, useState, type ReactNode } from "react";
import { dateienAus, KAMERA_EINGABE, ORDNER_EINGABE } from "@/lib/abnahme/foto-eingabe";
import { KameraOverlay } from "./KameraOverlay";

/** Beschriftung der Ordnerauswahl, überall gleich. */
export const ORDNER_LABEL = "Aus Ordner wählen";

/**
 * Gemeinsame Foto-Eingabe der Abnahme (1.26.1): Kamera (eigene Kameraansicht, sonst System-Kamera mit `capture`) und
 * „Aus Ordner wählen“ (Galerie/Dateien, ohne `capture`). Beide Wege liefern `File[]` an `onDateien`; die Verarbeitung
 * (1600 px, Vorschau, Original, lokal speichern, Sync) bleibt beim Aufrufer und ist für beide Wege dieselbe.
 * `overlay: false`: Kamera direkt über das System (Behebung, wie bisher).
 * `eingaben` muss gerendert werden (unsichtbare Felder + Kameraansicht).
 */
export function useFotoEingabe(onDateien: (d: File[]) => void, { overlay = true }: { overlay?: boolean } = {}): {
  kamera: () => void;
  ordner: () => void;
  eingaben: ReactNode;
} {
  const [offen, setOffen] = useState(false);
  const kameraFeld = useRef<HTMLInputElement>(null);
  const ordnerFeld = useRef<HTMLInputElement>(null);
  const aus = (e: React.ChangeEvent<HTMLInputElement>) => {
    const d = dateienAus(e.target);
    if (d.length) onDateien(d);
  };
  return {
    kamera: () => (overlay ? setOffen(true) : kameraFeld.current?.click()),
    ordner: () => ordnerFeld.current?.click(),
    eingaben: (
      <>
        <input ref={kameraFeld} {...KAMERA_EINGABE} hidden onChange={aus} />
        <input ref={ordnerFeld} {...ORDNER_EINGABE} hidden aria-label={ORDNER_LABEL} onChange={aus} />
        {offen && (
          <KameraOverlay
            onFertig={(d) => { setOffen(false); onDateien(d); }}
            onAbbrechen={() => setOffen(false)}
            onFallback={() => { setOffen(false); kameraFeld.current?.click(); }}
          />
        )}
      </>
    ),
  };
}

/** Ordner-Symbol (Strichstärke wie das Kamera-Symbol). */
export function OrdnerSymbol({ groesse = 24, strich = 2 }: { groesse?: number; strich?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={groesse} height={groesse} fill="none" stroke="currentColor" strokeWidth={strich} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
    </svg>
  );
}

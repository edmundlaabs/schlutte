"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

type Basis = { wert: string; onWert: (v: string) => void; verzoegerungMs?: number };

/**
 * Textfeld mit eigenem Zustand: Tippen rendert nur dieses Feld. Der Wert geht erst nach einer kurzen Pause, beim Verlassen
 * des Feldes und beim Entfernen der Komponente an `onWert` (das speichert und rendert die ganze Ansicht neu).
 * Hintergrund: Auf dem iPad ließ das Speichern bei jedem Tastendruck (ganzes Dokument nach IndexedDB + Neuaufbau der Ansicht)
 * die Eingabe ruckeln.
 */
function useEntprellt({ wert, onWert, verzoegerungMs = 400 }: Basis) {
  const [lokal, setLokal] = useState(wert);
  const [vorher, setVorher] = useState(wert);
  const [fokus, setFokus] = useState(false);
  if (wert !== vorher) {
    setVorher(wert);
    if (!fokus && wert !== lokal) setLokal(wert);
  }
  const neuester = useRef(wert);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callback = useRef(onWert);
  useEffect(() => {
    callback.current = onWert;
  });
  const flush = () => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    callback.current(neuester.current);
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => flushRef.current(), []);
  return {
    value: lokal,
    onChange: (v: string) => {
      setLokal(v);
      neuester.current = v;
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, verzoegerungMs);
    },
    onFocus: () => setFokus(true),
    onBlur: () => {
      setFokus(false);
      flush();
    },
  };
}

export function EntprelltInput({ wert, onWert, verzoegerungMs, ...rest }: Basis & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const h = useEntprellt({ wert, onWert, verzoegerungMs });
  return <input {...rest} value={h.value} onChange={(e) => h.onChange(e.target.value)} onFocus={h.onFocus} onBlur={h.onBlur} />;
}

export function EntprelltTextarea({ wert, onWert, verzoegerungMs, ...rest }: Basis & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const h = useEntprellt({ wert, onWert, verzoegerungMs });
  return <textarea {...rest} value={h.value} onChange={(e) => h.onChange(e.target.value)} onFocus={h.onFocus} onBlur={h.onBlur} />;
}

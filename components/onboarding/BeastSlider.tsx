"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Schieber „Beast Mode On“ am Ende des Intros: Knopf nach rechts ziehen (ab 85 % zündet er),
 * sonst federt er zurück. Tastatur: Enter oder Leertaste am Knopf (→ zündet über den Viewer).
 * onZug meldet die Stellung 0–1 (der Viewer lässt damit alles stärker wackeln).
 */
export function BeastSlider({
  label,
  gestartet,
  onStart,
  onZug,
}: {
  label: string;
  gestartet: boolean;
  onStart: () => void;
  onZug?: (anteil: number) => void;
}) {
  const spurRef = useRef<HTMLDivElement>(null);
  const zug = useRef<{ id: number; x0: number; max: number } | null>(null);
  const [pos, setPos] = useState(0); // 0–1
  const [ziehen, setZiehen] = useState(false);
  const voll = gestartet ? 1 : pos;
  useEffect(() => {
    onZug?.(voll);
  }, [voll, onZug]);

  const zuenden = () => {
    setPos(1);
    onStart();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (gestartet) return;
    const spur = spurRef.current;
    if (!spur) return;
    const knopf = e.currentTarget;
    knopf.setPointerCapture(e.pointerId);
    zug.current = { id: e.pointerId, x0: e.clientX - pos * (spur.clientWidth - knopf.offsetWidth - 8), max: spur.clientWidth - knopf.offsetWidth - 8 };
    setZiehen(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const z = zug.current;
    if (!z || z.id !== e.pointerId) return;
    setPos(Math.max(0, Math.min(1, (e.clientX - z.x0) / Math.max(1, z.max))));
  };
  const loslassen = (e: React.PointerEvent<HTMLButtonElement>) => {
    const z = zug.current;
    if (!z || z.id !== e.pointerId) return;
    zug.current = null;
    setZiehen(false);
    if (pos >= 0.85) zuenden();
    else setPos(0);
  };

  return (
    <div
      ref={spurRef}
      className={`ob-beast${ziehen ? " is-ziehen" : ""}${gestartet ? " is-an" : ""}`}
      style={{ "--ob-beast": voll } as React.CSSProperties}
    >
      <span className="ob-beast-fuellung" aria-hidden="true" />
      <span className="ob-beast-text" aria-hidden="true">
        {gestartet ? "Beast Mode an" : label}
      </span>
      <button
        type="button"
        className="ob-beast-knopf"
        aria-label={`${label} – zum Starten nach rechts schieben`}
        disabled={gestartet}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={loslassen}
        onPointerCancel={loslassen}
        onClick={(e) => {
          // Tastatur (Enter/Leertaste) löst click mit detail 0 aus; ein Mausklick ohne Ziehen zündet nicht
          if (e.detail === 0) zuenden();
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 2.5c3.2 2.4 4.8 5.9 4.6 10.4l2.4 2.9-.6 4-3.3-2H8.9l-3.3 2-.6-4 2.4-2.9C7.2 8.4 8.8 4.9 12 2.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="9.5" r="1.8" fill="currentColor" />
          <path d="M10.4 20.2 12 22.5l1.6-2.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

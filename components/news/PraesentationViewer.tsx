"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Folie, Praesentation } from "@/lib/news/praesentationen";
import "@/styles/news-praesentation.css";

/** Vollbild-Präsentation für NEWS und Release-Popup: Pfeile, Tastatur (← → Esc) und Wischen. */
export function PraesentationViewer({ praesentation, onClose }: { praesentation: Praesentation; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const anzahl = praesentation.folien.length;

  const geheZu = useCallback((i: number) => setIndex(Math.max(0, Math.min(anzahl - 1, i))), [anzahl]);
  const weiter = useCallback(() => setIndex((i) => Math.min(anzahl - 1, i + 1)), [anzahl]);
  const zurueck = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.querySelector<HTMLElement>(".np-close")?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      } else if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        weiter();
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        zurueck();
      } else if (event.key === "Tab" && dialog) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button:not([disabled])"));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey, true);
      previousFocus?.focus?.();
    };
  }, [onClose, weiter, zurueck]);

  // Beim Folienwechsel wieder oben beginnen (auf kleinen Bildschirmen scrollt die Folie).
  useEffect(() => {
    dialogRef.current?.querySelector(".np-buehne")?.scrollTo({ top: 0 });
  }, [index]);

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) weiter();
    else zurueck();
  };
  const onPointerCancel = () => {
    start.current = null;
  };

  const folie = praesentation.folien[index];

  return createPortal(
    <div
      ref={dialogRef}
      className="np-root"
      role="dialog"
      aria-modal="true"
      aria-label={praesentation.titel}
    >
      <div className="np-kopf">
        <span className="np-kicker">{praesentation.titel}</span>
        <span className="np-zaehler" aria-live="polite">{index + 1} / {anzahl}</span>
        <button type="button" className="np-close" aria-label="Präsentation schließen" onClick={onClose}>×</button>
      </div>
      <div
        className="np-buehne"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <FolieAnsicht key={index} folie={folie} />
      </div>
      <div className="np-fuss">
        <button type="button" className="np-nav" onClick={zurueck} disabled={index === 0} aria-label="Vorherige Folie">←</button>
        <div className="np-punkte" role="tablist" aria-label="Folien">
          {praesentation.folien.map((f, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Folie ${i + 1}: ${f.titel}`}
              className={`np-punkt${i === index ? " is-aktiv" : ""}`}
              onClick={() => geheZu(i)}
            />
          ))}
        </div>
        {index < anzahl - 1 ? (
          <button type="button" className="np-nav np-nav-haupt" onClick={weiter} aria-label="Nächste Folie">Weiter →</button>
        ) : (
          <button type="button" className="np-nav np-nav-haupt" onClick={onClose}>Fertig</button>
        )}
      </div>
    </div>,
    document.body
  );
}

function FolieAnsicht({ folie }: { folie: Folie }) {
  if (folie.art === "titel") {
    return (
      <section className="np-folie np-folie-titel">
        <p className="np-eyebrow">{folie.eyebrow}</p>
        <h2 className="np-titel np-titel-gross">{folie.titel}</h2>
        <p className="np-lead">{folie.lead}</p>
        {folie.fuss && <p className="np-folienfuss">{folie.fuss}</p>}
      </section>
    );
  }
  if (folie.art === "bild") {
    return (
      <section className="np-folie np-folie-bild">
        <div className="np-bild-text">
          <p className="np-eyebrow">{folie.eyebrow}</p>
          <h2 className="np-titel">{folie.titel}</h2>
          <ul className="np-liste">
            {folie.punkte.map((p) => (
              <li key={p.titel}><strong>{p.titel}</strong> {p.text}</li>
            ))}
          </ul>
          {folie.status && (
            <div className="np-status" aria-label="Die vier Status">
              <span className="np-chip is-ok">i. O.</span>
              <span className="np-chip is-mangel">Mangel</span>
              <span className="np-chip is-fehlt">fehlt</span>
              <span className="np-chip is-np">nicht prüfbar</span>
            </div>
          )}
        </div>
        <figure className="np-bild">
          {/* eslint-disable-next-line @next/next/no-img-element -- statisches Bild, bewusst ohne next/image */}
          <img src={folie.bild.src} alt={folie.bild.alt} />
          {folie.bild.hinweis && <figcaption>{folie.bild.hinweis}</figcaption>}
        </figure>
      </section>
    );
  }
  return (
    <section className={`np-folie np-folie-${folie.art}`}>
      <p className="np-eyebrow">{folie.eyebrow}</p>
      <h2 className="np-titel">{folie.titel}</h2>
      <div className={`np-${folie.art}`}>
        {folie.punkte.map((p, i) => (
          <div key={p.titel} className="np-element" style={{ animationDelay: `${i * 70}ms` }}>
            {folie.art === "schritte" && <span className="np-nr">{i + 1}</span>}
            {p.label && <span className="np-label">{p.label}</span>}
            <h3>{p.titel}</h3>
            <p>{p.text}</p>
          </div>
        ))}
      </div>
      {folie.fuss && <p className="np-folienfuss">{folie.fuss}</p>}
    </section>
  );
}

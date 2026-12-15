"use client";

import { useEffect, useRef, useState } from "react";
import { BRANDS, type BrandKey } from "@/lib/visitenkarten/brands";
import type { EigeneKarte } from "@/lib/data/visitenkarten-eigene";
import "@/styles/kalender.css";
import "@/styles/visitenkarte-panel.css";

const SPEICHER = "schlutte-visitenkarte-brand";
const BASIS = "https://intern.grabner.design";

/**
 * Eigene Visitenkarte im Seitenpanel (Button „Visitenkarte“ im Kopfbereich):
 * großer QR-Code zum Vorzeigen, Reiter je Brand (zuletzt gewählte bleibt vorausgewählt).
 */
export function VisitenkartePanel({ karten, onClose }: { karten: EigeneKarte[]; onClose: () => void }) {
  const [brand, setBrand] = useState<BrandKey>(karten[0].brand);
  const [kopiert, setKopiert] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const gemerkt = window.localStorage.getItem(SPEICHER);
        if (gemerkt && karten.some((k) => k.brand === gemerkt)) setBrand(gemerkt as BrandKey);
      } catch {
        /* privater Modus */
      }
    });
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [karten, onClose]);

  function waehle(b: BrandKey) {
    setBrand(b);
    try {
      window.localStorage.setItem(SPEICHER, b);
    } catch {
      /* egal */
    }
  }

  const k = karten.find((x) => x.brand === brand) ?? karten[0];
  const link = `${BASIS}/k/${k.slug}`;

  async function kopiere() {
    try {
      await navigator.clipboard.writeText(link);
      setKopiert(true);
      setTimeout(() => setKopiert(false), 2000);
    } catch {
      window.prompt("Zum Kopieren markieren:", link);
    }
  }

  return (
    <div className="kal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="kal-panel vkp" role="dialog" aria-modal="true" aria-label="Meine Visitenkarte" tabIndex={-1} ref={panel}>
        <header className="kal-kopf">
          <h2>Visitenkarte</h2>
          <button type="button" className="kal-x" aria-label="Schließen" onClick={onClose}>
            ×
          </button>
        </header>

        {karten.length > 1 && (
          <div className="vkp-reiter" role="tablist" aria-label="Brand wählen">
            {karten.map((x) => (
              <button key={x.brand} type="button" role="tab" aria-selected={x.brand === k.brand} onClick={() => waehle(x.brand)}>
                {BRANDS[x.brand].name}
              </button>
            ))}
          </div>
        )}

        <div className="vkp-qr" role="img" aria-label={`QR-Code der Visitenkarte ${BRANDS[k.brand].name}`} dangerouslySetInnerHTML={{ __html: k.qr }} />

        <div className="vkp-name">
          <strong>
            {k.vorname} {k.nachname}
          </strong>
          <span>
            {[k.position, BRANDS[k.brand].name].filter(Boolean).join(" · ")}
          </span>
        </div>

        <div className="vkp-aktionen">
          <a className="grb-btn grb-btn-quiet" href={`/k/${k.slug}?vorschau=1`} target="_blank" rel="noreferrer">
            Kontaktseite öffnen
          </a>
          <a className="grb-btn grb-btn-quiet" href={`/visitenkarte/${k.brand}/wallpaper?geraet=iphone`}>
            Wallpaper iPhone
          </a>
          <a className="grb-btn grb-btn-quiet" href={`/visitenkarte/${k.brand}/wallpaper?geraet=android`}>
            Wallpaper Android
          </a>
          <button className="grb-btn grb-btn-quiet" type="button" onClick={kopiere}>
            {kopiert ? "Kopiert" : "Link kopieren"}
          </button>
        </div>
        <p className="vkp-hinweis">Den Code mit der Kamera scannen: die Kontaktseite öffnet sich, der Kontakt lässt sich speichern.</p>
      </div>
    </div>
  );
}

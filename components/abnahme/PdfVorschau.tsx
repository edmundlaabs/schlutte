"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@/styles/pdf-vorschau.css";
import { starteVorgang } from "@/lib/fortschritt";

/**
 * PDF-Vorschau direkt auf der Seite (ohne externen PDF-Viewer): rendert die Seiten mit pdf.js als Canvas untereinander,
 * Zoom per Pinch oder +/−, Seitenzähler, Download. pdf.js (Legacy-Build für ältere Tablets) und sein Worker werden erst beim
 * Öffnen geladen; der Worker liegt lokal unter /pdfjs/ (vom Service Worker vorgehalten, funktioniert offline).
 */

export const PDFJS_WORKER_URL = "/pdfjs/pdf.worker.min.mjs";

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
type Dok = Awaited<ReturnType<Pdfjs["getDocument"]>["promise"]>;

let pdfjsPromise: Promise<Pdfjs> | null = null;
function ladePdfjs(): Promise<Pdfjs> {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return m;
  }, (e) => {
    pdfjsPromise = null; // fehlgeschlagenes Laden nicht merken, nächster Versuch lädt erneut
    throw e;
  });
  return pdfjsPromise;
}

/** Lädt Bibliothek und Worker vor (online), damit der Service Worker sie für den Offline-Betrieb ablegt. */
export function vorladenPdfVorschau(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  void ladePdfjs().catch(() => undefined);
  void fetch(PDFJS_WORKER_URL).catch(() => undefined);
}

export type PdfVorschauTexte = { titel: string; schliessen: string; herunterladen: string; seite: string; von: string; kleiner: string; groesser: string; laedt: string; fehler: string; oeffnen?: string };
export const PDF_TEXTE_DE: PdfVorschauTexte = { titel: "PDF-Vorschau", schliessen: "Schließen", herunterladen: "Herunterladen", seite: "Seite", von: "von", kleiner: "Verkleinern", groesser: "Vergrößern", laedt: "PDF wird geladen …", fehler: "Das PDF konnte nicht angezeigt werden.", oeffnen: "PDF wird geöffnet" };
export const PDF_TEXTE_EN: PdfVorschauTexte = { titel: "PDF preview", schliessen: "Close", herunterladen: "Download", seite: "Page", von: "of", kleiner: "Zoom out", groesser: "Zoom in", laedt: "Loading PDF …", fehler: "The PDF could not be displayed.", oeffnen: "Opening PDF" };

const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const klemme = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

function Seite({ dok, nr, breite, zoom, onSichtbar }: { dok: Dok; nr: number; breite: number; zoom: number; onSichtbar: (nr: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [nah, setNah] = useState(nr <= 2);
  const [verhaeltnis, setVerhaeltnis] = useState(1.414);

  // Seiten erst rendern, wenn sie in die Nähe des Sichtbereichs kommen (spart Speicher auf Tablets).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (eintraege) => {
        for (const e of eintraege) {
          if (e.isIntersecting) setNah(true);
          if (e.intersectionRatio > 0.3 || (e.isIntersecting && e.boundingClientRect.top < 120)) onSichtbar(nr);
        }
      },
      { rootMargin: "600px 0px", threshold: [0, 0.3, 0.6] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nr, onSichtbar]);

  useEffect(() => {
    if (!nah || !canvas.current || breite <= 0) return;
    let abgebrochen = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    void (async () => {
      const page = await dok.getPage(nr);
      const basis = page.getViewport({ scale: 1 });
      if (abgebrochen) return;
      setVerhaeltnis(basis.height / basis.width);
      const cssBreite = breite * zoom;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      // Pixel-Budget: sehr große Zoomstufen nicht mit voller Gerätedichte rendern (Safari-Speichergrenze).
      const maxPixel = 16_000_000;
      let scale = (cssBreite / basis.width) * dpr;
      const px = basis.width * scale * basis.height * scale;
      if (px > maxPixel) scale *= Math.sqrt(maxPixel / px);
      const vp = page.getViewport({ scale });
      const c = canvas.current;
      if (!c) return;
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      c.style.width = `${cssBreite}px`;
      c.style.height = `${cssBreite * (basis.height / basis.width)}px`;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      task = page.render({ canvasContext: ctx, viewport: vp, canvas: c });
      try {
        await task.promise;
      } catch {
        /* abgebrochen (Zoom geändert) */
      }
    })();
    return () => {
      abgebrochen = true;
      task?.cancel();
    };
  }, [dok, nr, nah, breite, zoom]);

  return (
    <div ref={box} className="abn-pdf-seite" data-seite={nr} style={{ width: breite * zoom, height: breite * zoom * verhaeltnis }}>
      <canvas ref={canvas} aria-label={`${nr}`} />
    </div>
  );
}

export function PdfVorschau({
  daten, dateiname, onDownload, onClose, texte = PDF_TEXTE_DE, overlay = true,
}: {
  /** PDF-Bytes oder Blob. */
  daten: Blob | Uint8Array | null;
  dateiname: string;
  /** Eigener Download (z. B. Teilen-Menü auf iPad); sonst ein normaler Download. */
  onDownload?: () => void | Promise<void>;
  onClose?: () => void;
  texte?: PdfVorschauTexte;
  /** Vollbild-Overlay (Standard) oder eingebettet. */
  overlay?: boolean;
}) {
  const [dok, setDok] = useState<Dok | null>(null);
  const [fehler, setFehler] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [aktuell, setAktuell] = useState(1);
  const [breite, setBreite] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const pointer = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  // Dokument laden
  const oeffnenTitel = texte.oeffnen ?? texte.laedt.replace(/\s*…$/, "");
  useEffect(() => {
    if (!daten) return;
    let abgebrochen = false;
    let ladevorgang: { destroy: () => Promise<void> } | null = null;
    void (async () => {
      const v = starteVorgang(oeffnenTitel, { dauerMs: 1500 });
      try {
        const bytes = daten instanceof Blob ? new Uint8Array(await daten.arrayBuffer()) : new Uint8Array(daten);
        v.melde(20);
        const pdfjs = await ladePdfjs();
        v.melde(50);
        const task = pdfjs.getDocument({ data: bytes });
        ladevorgang = task;
        const d = await task.promise;
        v.fertig();
        if (abgebrochen) return;
        setDok(d);
      } catch (e) {
        v.fehler();
        console.error("PDF-Vorschau", e);
        if (!abgebrochen) setFehler(true);
      }
    })();
    return () => {
      abgebrochen = true;
      void ladevorgang?.destroy();
    };
  }, [daten, oeffnenTitel]);

  // Seitenbreite = Breite des Anzeigebereichs (bei Zoom 1 passt die Seite genau hinein)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Auf großen Bildschirmen nicht über ~A4-Lesebreite hinaus (bei Zoom 100 %); auf Tablets füllt die Seite die Breite.
    const messen = () => setBreite(Math.max(0, Math.min(920, Math.floor(el.clientWidth - 24))));
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Esc schließt das Overlay
  useEffect(() => {
    if (!overlay || !onClose) return;
    const taste = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [overlay, onClose]);

  const zoomen = useCallback((z: number) => setZoom(klemme(z)), []);

  // Pinch-Zoom (zwei Finger); ein Finger scrollt normal
  const dist = () => {
    const [a, b] = [...pointer.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const seiten = useMemo(() => (dok ? Array.from({ length: dok.numPages }, (_, i) => i + 1) : []), [dok]);
  const sichtbar = useCallback((n: number) => setAktuell(n), []);

  async function herunterladen() {
    if (onDownload) return void (await onDownload());
    if (!daten) return;
    const blob = daten instanceof Blob ? daten : new Blob([daten as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  return (
    <div className={overlay ? "abn-pdf is-overlay" : "abn-pdf"} role={overlay ? "dialog" : "region"} aria-modal={overlay || undefined} aria-label={texte.titel}>
      <div className="abn-pdf-leiste">
        {overlay && onClose && (
          <button type="button" className="abn-pdf-btn abn-pdf-schliessen" onClick={onClose} aria-label={texte.schliessen} title={texte.schliessen}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
        <strong className="abn-pdf-titel">{texte.titel}</strong>
        <span className="abn-pdf-zaehler" aria-live="polite">{dok ? `${texte.seite} ${aktuell} ${texte.von} ${dok.numPages}` : ""}</span>
        <span className="abn-pdf-zoom" role="group" aria-label="Zoom">
          <button type="button" className="abn-pdf-btn" aria-label={texte.kleiner} disabled={zoom <= ZOOM_MIN} onClick={() => setZoom((z) => klemme(z - 0.25))}>−</button>
          <span className="abn-pdf-prozent">{Math.round(zoom * 100)} %</span>
          <button type="button" className="abn-pdf-btn" aria-label={texte.groesser} disabled={zoom >= ZOOM_MAX} onClick={() => setZoom((z) => klemme(z + 0.25))}>+</button>
        </span>
        <button type="button" className="abn-pdf-btn is-primary" onClick={herunterladen} disabled={!daten}>{texte.herunterladen}</button>
      </div>
      <div
        ref={scroller}
        className="abn-pdf-flaeche"
        onPointerDown={(e) => {
          pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointer.current.size === 2) pinch.current = { dist: dist(), zoom };
        }}
        onPointerMove={(e) => {
          if (!pointer.current.has(e.pointerId)) return;
          pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointer.current.size === 2 && pinch.current && pinch.current.dist > 0) zoomen(pinch.current.zoom * (dist() / pinch.current.dist));
        }}
        onPointerUp={(e) => { pointer.current.delete(e.pointerId); pinch.current = null; }}
        onPointerCancel={(e) => { pointer.current.delete(e.pointerId); pinch.current = null; }}
      >
        {fehler && <p className="abn-pdf-fehler" role="alert">{texte.fehler}</p>}
        {!dok && !fehler && <p className="abn-pdf-info">{texte.laedt}</p>}
        <div className="abn-pdf-seiten">
          {dok && breite > 0 && seiten.map((n) => <Seite key={n} dok={dok} nr={n} breite={breite} zoom={zoom} onSichtbar={sichtbar} />)}
        </div>
      </div>
    </div>
  );
}

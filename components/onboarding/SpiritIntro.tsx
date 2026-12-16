"use client";

import { useEffect, useRef } from "react";
import {
  SPIRIT_BAENDER,
  SPIRIT_FARBEN,
  SPIRIT_ZEITEN,
  bandY,
  duenneAus,
  maxPartikel,
  type SpiritBand,
} from "@/lib/onboarding/spirit-farben";

/**
 * Intro „Grabner Spirit“ (Canvas) nach ../Onboarding/grabner-spirit-prototyp.html:
 * Polarlicht in Salbei/Messing/Sand, tausende feine Lichtpunkte lösen sich mit kurzen Spuren aus den Bändern
 * und bauen den Schriftzug auf; die Schrift wird erst danach aus der Unschärfe scharf. Danach Eyebrow und
 * die vier Werte; das Licht bleibt oben stehen. Ca. 9 s. Weiter geht es über den Schieber „Beast Mode On“
 * (OnboardingViewer).
 *
 * - Überspringen jederzeit, danach „Nochmal“.
 * - prefers-reduced-motion → fertiges Standbild.
 * - requestAnimationFrame stoppt beim Unmount und bei verstecktem Tab (Zeit läuft dann nicht weiter).
 * - Resize berechnet neu; Partikel je Gerät begrenzt und bei < 50 fps halbiert.
 */
export function SpiritIntro({
  eyebrow,
  titel,
  werte,
  onFertig,
}: {
  eyebrow: string;
  titel: string;
  werte: string[];
  onFertig?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const auroraRef = useRef<HTMLCanvasElement>(null);
  const partsRef = useRef<HTMLCanvasElement>(null);
  const titelRef = useRef<HTMLHeadingElement>(null);
  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const werteRef = useRef<HTMLUListElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);
  const onFertigRef = useRef(onFertig);

  useEffect(() => {
    onFertigRef.current = onFertig;
  }, [onFertig]);

  useEffect(() => {
    const stage = stageRef.current;
    const ac = auroraRef.current;
    const pc = partsRef.current;
    const titelEl = titelRef.current;
    const eyebrowEl = eyebrowRef.current;
    const werteEl = werteRef.current;
    const skipB = skipRef.current;
    const replayB = replayRef.current;
    if (!stage || !ac || !pc || !titelEl || !eyebrowEl || !werteEl || !skipB || !replayB) return;
    const ax = ac.getContext("2d");
    const px = pc.getContext("2d");
    if (!ax || !px) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const werteLi = Array.from(werteEl.querySelectorAll("li"));
    const textEls = [titelEl, eyebrowEl, ...werteLi];

    type Partikel = {
      tx: number; ty: number; u: number; b: SpiritBand; delay: number; dur: number;
      cx: number; cy: number; tw: number; s: number; sw: number;
    };
    let W = 0, H = 0, dpr = 1, AW = 240, AH = 240;
    let parts: Partikel[] = [];
    let t0 = 0;
    let done = false;
    let raf = 0;
    let aktiv = true;
    let verstecktSeit = 0;
    // FPS-Messung der ersten Frames: bei < 50 fps Partikel halbieren (einmalig)
    let messFrames = 0, messStart = 0, reduziert = false;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = stage!.clientWidth;
      H = stage!.clientHeight;
      pc!.width = Math.max(1, Math.round(W * dpr));
      pc!.height = Math.max(1, Math.round(H * dpr));
      AW = 240;
      AH = Math.max(1, Math.round((240 * H) / Math.max(1, W)));
      ac!.width = AW;
      ac!.height = AH;
    }

    function drawAurora(t: number) {
      ax!.globalCompositeOperation = "source-over";
      ax!.clearRect(0, 0, AW, AH);
      ax!.globalCompositeOperation = "lighter";
      for (const b of SPIRIT_BAENDER) {
        for (let x = 0; x < AW; x += 2) {
          const u = x / AW, y = bandY(b, u, t) * AH;
          const hh = b.h * AH * (0.6 + 0.4 * Math.sin(u * 5 + t * 0.3 + b.ph));
          const flick = (0.6 + 0.4 * Math.sin(u * 23 + t * 1.1 + b.ph * 3)) * (0.7 + 0.3 * Math.sin(u * 90 + t * 0.8 + b.ph));
          const grd = ax!.createLinearGradient(0, y - hh, 0, y + 4);
          grd.addColorStop(0, `rgba(${b.c},0)`);
          grd.addColorStop(0.75, `rgba(${b.c},${b.a * flick * 0.6})`);
          grd.addColorStop(1, `rgba(${b.c},${b.a * flick})`);
          ax!.fillStyle = grd;
          ax!.fillRect(x, y - hh, 2.4, hh + 4);
        }
      }
    }

    // Zielpunkte aus dem gerenderten Schriftzug (relativ zur Bühne)
    function targets(): [number, number][] {
      const r = titelEl!.getBoundingClientRect();
      const s = stage!.getBoundingClientRect();
      const cs = getComputedStyle(titelEl!);
      const oc = document.createElement("canvas");
      oc.width = Math.max(1, W);
      oc.height = Math.max(1, H);
      const o = oc.getContext("2d");
      if (!o) return [];
      o.fillStyle = "#fff";
      o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillText(titelEl!.textContent ?? "", W / 2, r.top - s.top + r.height / 2);
      const d = o.getImageData(0, 0, oc.width, oc.height).data;
      // Feines Raster: viele kleine Lichtpunkte statt weniger grober
      const gap = W < 600 ? 2 : 3;
      const pts: [number, number][] = [];
      for (let y = 0; y < oc.height; y += gap)
        for (let x = 0; x < oc.width; x += gap) if (d[(y * oc.width + x) * 4 + 3] > 140) pts.push([x, y]);
      const kerne = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
      return duenneAus(pts, maxPartikel(W, kerne));
    }

    function build() {
      parts = targets().map(([x, y]) => {
        const sx = x / Math.max(1, W);
        return {
          tx: x,
          ty: y,
          // Startpunkt im Polarlicht nahe der eigenen Spalte: die Schrift „tropft“ aus dem Licht
          u: Math.max(0, Math.min(1, sx + (Math.random() - 0.5) * 0.5)),
          b: SPIRIT_BAENDER[(Math.random() * SPIRIT_BAENDER.length) | 0],
          delay: 0.3 + Math.random() * 1.8 + sx * 0.8,
          dur: 1.8 + Math.random() * 1.3,
          cx: (Math.random() - 0.5) * W * 0.22,
          cy: -H * (0.02 + Math.random() * 0.12),
          tw: Math.random() * 6.28,
          s: 0.7 + Math.random() * 0.9,
          sw: 4 + Math.random() * 10,
        };
      });
    }

    const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
    const [br, bg, bb] = SPIRIT_FARBEN.bone;

    function drawParts(t: number) {
      px!.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Kurze Lichtspuren: das vorige Bild nur teilweise löschen
      px!.globalCompositeOperation = "destination-out";
      px!.fillStyle = "rgba(0,0,0,0.32)";
      px!.fillRect(0, 0, W, H);
      px!.globalCompositeOperation = "lighter";
      const fade = Math.max(0, Math.min(1, (t - SPIRIT_ZEITEN.partikelAusblenden) / 1.6));
      if (fade >= 1) {
        px!.clearRect(0, 0, W, H);
        return;
      }
      for (const p of parts) {
        const raw = (t - 0.6 - p.delay) / p.dur;
        if (raw <= 0) continue;
        const q = ease(Math.min(1, raw));
        const sx = p.u * W, sy = bandY(p.b, p.u, t) * H;
        const mx = (sx + p.tx) / 2 + p.cx * (1 - q), my = (sy + p.ty) / 2 + p.cy;
        // Seitliches Wehen wie ein Polarlichtfaden, das zum Ziel hin ausklingt
        const wehen = Math.sin(t * 2.2 + p.tw) * p.sw * (1 - q) * q * 4;
        const ix = (1 - q) * (1 - q) * sx + 2 * (1 - q) * q * mx + q * q * p.tx + wehen;
        const iy = (1 - q) * (1 - q) * sy + 2 * (1 - q) * q * my + q * q * p.ty;
        const a = Math.min(1, raw * 2.5) * (1 - fade) * (0.5 + 0.5 * Math.sin(t * 3 + p.tw));
        const [r, g, b] = p.b.c;
        const gr = p.s * (1.7 - 0.8 * q);
        px!.fillStyle = `rgba(${(r + (br - r) * q) | 0},${(g + (bg - g) * q) | 0},${(b + (bb - b) * q) | 0},${a})`;
        px!.fillRect(ix - gr / 2, iy - gr / 2, gr, gr);
      }
    }

    function frame(now: number) {
      if (!aktiv) return;
      const t = (now - t0) / 1000;
      if (!reduziert && !done) {
        if (messFrames === 0) messStart = now;
        messFrames++;
        if (messFrames === 31) {
          const mittel = (now - messStart) / 30;
          if (mittel > 20) parts = parts.filter((_, i) => i % 2 === 0);
          reduziert = true;
        }
      }
      drawAurora(t);
      if (!done) {
        drawParts(t);
        if (t > SPIRIT_ZEITEN.titel) titelEl!.classList.add("on");
        if (t > SPIRIT_ZEITEN.eyebrow) eyebrowEl!.classList.add("on");
        werteLi.forEach((li, i) => {
          if (t > SPIRIT_ZEITEN.werteAb + i * SPIRIT_ZEITEN.werteAbstand) li.classList.add("on");
        });
        if (t > SPIRIT_ZEITEN.ende) finish();
      }
      raf = requestAnimationFrame(frame);
    }

    function finish() {
      done = true;
      px!.setTransform(1, 0, 0, 1, 0, 0);
      px!.clearRect(0, 0, pc!.width, pc!.height);
      ac!.style.opacity = "1";
      textEls.forEach((e) => e.classList.add("on"));
      skipB!.hidden = true;
      replayB!.hidden = false;
      onFertigRef.current?.();
    }

    function start() {
      cancelAnimationFrame(raf);
      done = false;
      messFrames = 0;
      reduziert = false;
      textEls.forEach((e) => e.classList.remove("on"));
      skipB!.hidden = false;
      replayB!.hidden = true;
      size();
      build();
      ac!.style.opacity = "0";
      requestAnimationFrame(() => {
        ac!.style.opacity = "1";
      });
      t0 = performance.now();
      if (reduce) {
        drawAurora(0);
        finish();
        // Standbild: kein Animationsloop
        aktiv = false;
        return;
      }
      aktiv = true;
      raf = requestAnimationFrame(frame);
    }

    const onSkip = () => finish();
    const onReplay = () => start();
    skipB.addEventListener("click", onSkip);
    replayB.addEventListener("click", onReplay);

    let rt = 0;
    const onResize = () => {
      window.clearTimeout(rt);
      rt = window.setTimeout(() => {
        size();
        if (!done) build();
        if (reduce || !aktiv) drawAurora(done ? 0 : (performance.now() - t0) / 1000);
      }, 200);
    };
    window.addEventListener("resize", onResize);

    const onVisibility = () => {
      if (reduce) return;
      if (document.hidden) {
        aktiv = false;
        verstecktSeit = performance.now();
        cancelAnimationFrame(raf);
      } else if (!aktiv) {
        // Versteckte Zeit nicht mitzählen, damit die Animation dort weiterläuft, wo sie stand
        t0 += performance.now() - verstecktSeit;
        aktiv = true;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    let abgebrochen = false;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    (fonts ? fonts.load('300 64px "IBM Plex Sans"') : Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (!abgebrochen) start();
      });

    return () => {
      abgebrochen = true;
      aktiv = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(rt);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      skipB.removeEventListener("click", onSkip);
      replayB.removeEventListener("click", onReplay);
    };
  }, []);

  return (
    <div ref={stageRef} className="sp-stage" data-spirit>
      <canvas ref={auroraRef} className="sp-aurora" aria-hidden="true" />
      <canvas ref={partsRef} className="sp-parts" aria-hidden="true" />
      <div className="sp-copy">
        <p ref={eyebrowRef} className="sp-eyebrow">{eyebrow}</p>
        <h2 ref={titelRef} className="sp-titel">{titel}</h2>
        <ul ref={werteRef} className="sp-werte">
          {werte.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>
      <div className="sp-bar">
        <button ref={skipRef} type="button" className="sp-btn">Überspringen</button>
        <button ref={replayRef} type="button" className="sp-btn" hidden>Nochmal</button>
      </div>
    </div>
  );
}

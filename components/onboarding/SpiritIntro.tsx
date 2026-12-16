"use client";

import { useEffect, useId, useRef } from "react";
import { useOberflaeche } from "@/components/onboarding/sprache";
import {
  SPIRIT_BAENDER,
  SPIRIT_FARBEN,
  SPIRIT_ZEITEN,
  anzahlSchwaden,
  bandY,
  nebelDichte,
  nebelVerlauf,
  type Rgb,
} from "@/lib/onboarding/spirit-farben";

/**
 * Intro „Grabner Spirit“ nach ../Onboarding/grabner-spirit-prototyp.html: Polarlicht in Salbei/Messing/Sand,
 * daraus sinken Nebelschwaden, ziehen sich um den Schriftzug zusammen, und die Schrift wird aus dem wirbelnden
 * Nebel scharf (SVG-Filter: Rauschen verzerrt und verwischt die Buchstaben, beides klingt ab). Der Nebel ist nur der
 * Aufbau: danach löst er sich ganz auf, Eyebrow und die vier Werte erscheinen, das Polarlicht bleibt in Bewegung.
 * Ca. 7 s. Weiter geht es über den Schieber „Beast Mode On“ (OnboardingViewer).
 *
 * - Überspringen jederzeit, danach „Nochmal“.
 * - prefers-reduced-motion → fertiges Standbild.
 * - requestAnimationFrame stoppt beim Unmount und bei verstecktem Tab (Zeit läuft dann nicht weiter).
 * - Resize berechnet neu; Schwaden je Gerät begrenzt und bei < 50 fps halbiert; Nebel in halber Auflösung.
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
  const t = useOberflaeche();
  const filterId = `sp-nebel-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const turbRef = useRef<SVGFETurbulenceElement>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);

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

    const turb = turbRef.current;
    const disp = dispRef.current;
    const blur = blurRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const werteLi = Array.from(werteEl.querySelectorAll("li"));
    const textEls = [eyebrowEl, ...werteLi];

    type Schwade = {
      sx: number; sy: number; tx: number; ty: number; r: number; str: number; rot: number;
      bild: number; a: number; ph: number; delay: number; dur: number;
    };
    let W = 0, H = 0, AW = 240, AH = 240, FW = 1, FH = 1;
    let schwaden: Schwade[] = [];
    let t0 = 0;
    let done = false;
    let raf = 0;
    let aktiv = true;
    let verstecktSeit = 0;
    // FPS-Messung der ersten Frames: bei < 50 fps Schwaden halbieren (einmalig)
    let messFrames = 0, messStart = 0, reduziert = false;
    // Nebel in halber Auflösung (CSS streckt und verwischt ohnehin)
    const NEBEL_SKALA = 0.5;

    function size() {
      W = stage!.clientWidth;
      H = stage!.clientHeight;
      FW = Math.max(1, Math.round(W * NEBEL_SKALA));
      FH = Math.max(1, Math.round(H * NEBEL_SKALA));
      pc!.width = FW;
      pc!.height = FH;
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

    // Wolken-Bilder: je Farbe eine unregelmäßige, weiche Schwade aus vielen überlagerten Tupfen (einmal gerendert)
    // Farben des Polarlichts (kaum Weiß), damit der Nebel wie aus dem Licht gezogen wirkt statt grau
    const FARBEN: Rgb[] = [SPIRIT_FARBEN.salbei, SPIRIT_FARBEN.messing, SPIRIT_FARBEN.sand, SPIRIT_FARBEN.salbeiTief, SPIRIT_FARBEN.bone];
    const bilder = FARBEN.map((c, k) => {
      const g = 160;
      const oc = document.createElement("canvas");
      oc.width = g;
      oc.height = g;
      const o = oc.getContext("2d");
      if (!o) return oc;
      let saat = 17 + k * 31;
      const zufall = () => ((saat = (saat * 9301 + 49297) % 233280) / 233280);
      for (let n = 0; n < 22; n++) {
        const w = zufall() * Math.PI * 2, d = Math.sqrt(zufall()) * g * 0.28;
        const x = g / 2 + Math.cos(w) * d, y = g / 2 + Math.sin(w) * d * 0.7;
        const r = g * (0.12 + zufall() * 0.2);
        const grd = o.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0, `rgba(${c},0.14)`);
        grd.addColorStop(0.5, `rgba(${c},0.05)`);
        grd.addColorStop(1, `rgba(${c},0)`);
        o.fillStyle = grd;
        o.fillRect(0, 0, g, g);
      }
      return oc;
    });

    // Schwaden: Start im Polarlicht, Ziel rund um den Schriftzug
    function build() {
      const r = titelEl!.getBoundingClientRect();
      const s = stage!.getBoundingClientRect();
      const tl = r.left - s.left, tw = r.width, tm = r.top - s.top + r.height / 2;
      const kerne = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
      const n = anzahlSchwaden(W, kerne);
      const basis = Math.min(200, Math.max(70, W * 0.12));
      schwaden = Array.from({ length: n }, (_, i) => {
        const u = Math.random();
        const b = SPIRIT_BAENDER[i % SPIRIT_BAENDER.length];
        // Ziel: gleichmäßig über die Breite des Schriftzugs, mit Streuung in der Höhe
        const fx = (i + Math.random()) / n;
        return {
          sx: u * W,
          sy: bandY(b, u, 0) * H,
          tx: tl + fx * tw + (Math.random() - 0.5) * tw * 0.12,
          ty: tm + (Math.random() - 0.5) * r.height * 0.9,
          r: basis * (0.55 + Math.random() * 0.7),
          str: 2.2 + Math.random() * 2,
          rot: (Math.random() - 0.5) * 0.3,
          bild: (Math.random() * bilder.length) | 0,
          a: 0.25 + Math.random() * 0.3,
          ph: Math.random() * 6.28,
          // gestaffelt über gut 1,5 s, jede Schwade braucht 2,2–3,4 s bis zum Schriftzug
          delay: Math.random() * 1.1 + fx * 0.5,
          dur: 2.2 + Math.random() * 1.2,
        };
      });
    }

    const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

    function drawNebel(t: number) {
      px!.setTransform(1, 0, 0, 1, 0, 0);
      px!.clearRect(0, 0, FW, FH);
      const dichte = nebelDichte(t);
      if (dichte <= 0.001) return;
      px!.setTransform(NEBEL_SKALA, 0, 0, NEBEL_SKALA, 0, 0);
      // Nach dem Lichten steigen die Schwaden leicht und weiten sich
      const lichten = Math.max(0, Math.min(1, (t - SPIRIT_ZEITEN.nebelLichten) / 3));
      for (const w of schwaden) {
        const raw = (t - SPIRIT_ZEITEN.nebelAb - w.delay) / w.dur;
        if (raw <= 0) continue;
        const q = ease(Math.min(1, raw));
        const x = w.sx + (w.tx - w.sx) * q + Math.sin(t * 0.21 + w.ph) * w.r * 0.35 + Math.sin(t * 0.07 + w.ph * 2) * W * 0.04;
        const y = w.sy + (w.ty - w.sy) * q + Math.sin(t * 0.33 + w.ph * 1.7) * w.r * 0.1 - lichten * w.r * 0.25;
        const rr = w.r * (0.7 + 0.3 * q) * (1 + 0.3 * lichten);
        px!.globalAlpha = Math.min(1, raw * 2) * w.a * dichte;
        px!.save();
        px!.translate(x, y);
        px!.rotate(w.rot + Math.sin(t * 0.15 + w.ph) * 0.12);
        px!.scale(w.str, 1);
        px!.drawImage(bilder[w.bild], -rr, -rr, rr * 2, rr * 2);
        px!.restore();
      }
      px!.globalAlpha = 1;
    }

    // Schrift aus dem Nebel: Rauschen verzerrt und verwischt, beides klingt ab
    function setzeTitel(t: number) {
      const v = nebelVerlauf(t);
      titelEl!.style.opacity = String(v.deckkraft);
      if (v.verzerrung < 0.5 && v.unschaerfe < 0.1) {
        titelEl!.style.filter = "none";
        return;
      }
      titelEl!.style.filter = `url(#${filterId})`;
      disp?.setAttribute("scale", v.verzerrung.toFixed(1));
      blur?.setAttribute("stdDeviation", v.unschaerfe.toFixed(2));
      // langsames Wirbeln des Rauschens
      turb?.setAttribute("baseFrequency", `${(0.007 + 0.002 * Math.sin(t * 0.9)).toFixed(4)} ${(0.022 + 0.005 * Math.cos(t * 0.7)).toFixed(4)}`);
    }

    function frame(now: number) {
      if (!aktiv) return;
      const t = (now - t0) / 1000;
      if (!reduziert && !done) {
        if (messFrames === 0) messStart = now;
        messFrames++;
        if (messFrames === 31) {
          const mittel = (now - messStart) / 30;
          if (mittel > 20) schwaden = schwaden.filter((_, i) => i % 2 === 0);
          reduziert = true;
        }
      }
      drawAurora(t);
      drawNebel(t);
      if (!done) {
        setzeTitel(t);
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
      // Zeit auf „gelichtet“ springen lassen, damit der Rest-Nebel weiterzieht statt neu aufzuziehen
      const jetzt = (performance.now() - t0) / 1000;
      if (jetzt < SPIRIT_ZEITEN.ende) t0 -= (SPIRIT_ZEITEN.ende - jetzt) * 1000;
      setzeTitel(SPIRIT_ZEITEN.ende);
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
      titelEl!.style.opacity = "0";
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
        drawNebel(SPIRIT_ZEITEN.ende);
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
        build();
        if (reduce || !aktiv) {
          drawAurora(done ? 0 : (performance.now() - t0) / 1000);
          drawNebel(SPIRIT_ZEITEN.ende);
        }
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
  }, [filterId]);

  return (
    <div ref={stageRef} className="sp-stage" data-spirit>
      <canvas ref={auroraRef} className="sp-aurora" aria-hidden="true" />
      <canvas ref={partsRef} className="sp-parts sp-nebel" aria-hidden="true" />
      <svg className="sp-filter" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id={filterId} x="-15%" y="-90%" width="130%" height="280%" colorInterpolationFilters="sRGB">
          <feTurbulence ref={turbRef} type="fractalNoise" baseFrequency="0.007 0.022" numOctaves={3} seed={7} result="rauschen" />
          <feDisplacementMap ref={dispRef} in="SourceGraphic" in2="rauschen" scale="170" xChannelSelector="R" yChannelSelector="G" result="verzerrt" />
          <feGaussianBlur ref={blurRef} in="verzerrt" stdDeviation="11" />
        </filter>
      </svg>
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
        <button ref={skipRef} type="button" className="sp-btn">{t.ueberspringen}</button>
        <button ref={replayRef} type="button" className="sp-btn" hidden>{t.nochmal}</button>
      </div>
    </div>
  );
}

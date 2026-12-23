"use client";

import { useEffect, useRef } from "react";

const FARBEN = ["#C9A227", "#E4572E", "#2E86AB", "#5BA66B", "#E88EB0", "#F2C14E"];
/** So lange kommen neue Stücke von oben nach, danach fallen die letzten aus dem Bild. */
const REGEN_S = 5;

/** Einmal je Öffnen der Webseite, nicht bei jedem Zurück zur Startseite. */
let gelaufen = false;

type Stueck = { x: number; y: number; b: number; h: number; vy: number; phase: number; dreh: number; farbe: string };

/** Konfettiregen über der ganzen Seite. Fängt keine Klicks ab; bei „Bewegung reduzieren“ bleibt er aus. */
export function Konfetti() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || gelaufen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const groesse = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    groesse();
    window.addEventListener("resize", groesse);

    const neu = (y: number): Stueck => ({
      x: Math.random() * window.innerWidth,
      y,
      b: 6 + Math.random() * 6,
      h: 9 + Math.random() * 7,
      vy: 200 + Math.random() * 200,
      phase: Math.random() * Math.PI * 2,
      dreh: 2 + Math.random() * 4,
      farbe: FARBEN[Math.floor(Math.random() * FARBEN.length)],
    });
    const anzahl = Math.min(180, Math.max(70, Math.round(window.innerWidth / 7)));
    let stuecke = Array.from({ length: anzahl }, () => neu(-20 - Math.random() * window.innerHeight * 0.8));

    let raf = 0;
    let letzte = 0;
    // Eigene Uhr statt Wanduhr: Ruckelt das Gerät, wird der Regen langsamer, aber nicht abgeschnitten.
    let s = 0;
    const bild = (t: number) => {
      if (!letzte) {
        letzte = t;
        gelaufen = true;
      }
      const dt = Math.min((t - letzte) / 1000, 0.05);
      letzte = t;
      s += dt;
      const regnet = s < REGEN_S;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      stuecke = stuecke.flatMap((p) => {
        p.y += p.vy * dt;
        p.x += Math.sin(s * 2 + p.phase) * 40 * dt;
        if (p.y > window.innerHeight + 20) return regnet ? [neu(-20)] : [];
        // Was nach dem Regen noch über dem Bild wartet, fällt nicht mehr herein.
        if (!regnet && p.y < -20) return [];
        const winkel = s * p.dreh + p.phase;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(winkel);
        ctx.scale(1, Math.cos(winkel * 1.7));
        ctx.fillStyle = p.farbe;
        ctx.fillRect(-p.b / 2, -p.h / 2, p.b, p.h);
        ctx.restore();
        return [p];
      });
      if (stuecke.length) raf = requestAnimationFrame(bild);
    };
    raf = requestAnimationFrame(bild);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", groesse);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="no-print"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 1300 }}
    />
  );
}

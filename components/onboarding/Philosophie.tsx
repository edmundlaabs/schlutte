"use client";

import type { PhilosophieFolie, PhilosophieMotiv } from "@/lib/onboarding/typen";
import { useOberflaeche } from "@/components/onboarding/sprache";

/**
 * Philosophie (Kapitel 1): dunkle Folien mit Zeitstrahl über die vier Punkte und je einem Motiv.
 * Alle Bewegungen sind CSS (styles/onboarding.css, .ob-philo*); prefers-reduced-motion zeigt den Endzustand.
 */

export function Zeitstrahl({
  stationen,
  aktiv,
  onWaehle,
}: {
  stationen: { kurz: string; index: number }[];
  aktiv: number;
  onWaehle: (index: number) => void;
}) {
  const n = stationen.length;
  const anteil = n > 1 ? Math.max(0, aktiv) / (n - 1) : 0;
  const t = useOberflaeche();
  return (
    <nav className="ob-zeit" aria-label={t.philosophie} style={{ "--ob-zeit-n": n } as React.CSSProperties}>
      <div className="ob-zeit-linie" aria-hidden="true">
        <span className="ob-zeit-fuellung" style={{ transform: `scaleX(${anteil})` }} />
      </div>
      <ol>
        {stationen.map((s, i) => (
          <li
            key={s.index}
            className={`ob-zeit-punkt${i < aktiv ? " is-vorbei" : ""}${i === aktiv ? " is-aktiv" : ""}`}
            style={{ animationDelay: `${0.25 + i * 0.12}s` }}
          >
            <button type="button" onClick={() => onWaehle(s.index)} aria-current={i === aktiv ? "step" : undefined}>
              <span className="ob-zeit-knoten" aria-hidden="true" />
              <span className="ob-zeit-nr">{String(i + 1).padStart(2, "0")}</span>
              <span className="ob-zeit-name">{s.kurz}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PhilosophieAnsicht({ folie, nummer }: { folie: PhilosophieFolie; nummer: number }) {
  return (
    <section className={`ob-philo-folie is-${folie.motiv}`}>
      <div className="ob-philo-motiv">
        <Motiv art={folie.motiv} />
      </div>
      <div className="ob-philo-text">
        <span className="ob-philo-nr" aria-hidden="true">
          {String(nummer).padStart(2, "0")}
        </span>
        <p className="np-eyebrow">{folie.eyebrow}</p>
        <h2 className="ob-philo-titel">{folie.titel}</h2>
        <p className="ob-philo-lead">{folie.lead}</p>
      </div>
    </section>
  );
}

function Motiv({ art }: { art: PhilosophieMotiv }) {
  switch (art) {
    case "interior":
      return <MotivInterior />;
    case "innovation":
      return <MotivInnovation />;
    case "team":
      return <MotivTeam />;
    case "generationen":
      return <MotivGenerationen />;
  }
}

/** Linie, die sich selbst zeichnet (pathLength 1 → stroke-dashoffset in CSS). */
function Strich({ d, i, klasse = "" }: { d: string; i: number; klasse?: string }) {
  return <path d={d} pathLength={1} className={`ob-m-strich ${klasse}`} style={{ animationDelay: `${0.2 + i * 0.12}s` }} />;
}

/** 1 · Spezialisten für Interior: Raum in Perspektive zeichnet sich, Sideboard, Leuchte, Maßstab. */
function MotivInterior() {
  const linien = [
    "M60 60 L340 60 L340 340 L60 340 Z", // Rahmen
    "M130 120 L270 120 L270 250 L130 250 Z", // Rückwand
    "M60 60 L130 120",
    "M340 60 L270 120",
    "M60 340 L130 250",
    "M340 340 L270 250",
    "M95 295 L305 295", // Fuge Boden
    "M150 205 L250 205 L250 245 L150 245 Z", // Sideboard
    "M183 205 L183 245 M217 205 L217 245",
    "M200 120 L200 158", // Pendel
  ];
  return (
    <svg viewBox="0 0 400 400" className="ob-m ob-m-interior" aria-hidden="true">
      <defs>
        <radialGradient id="ob-licht" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--gd-brass-soft)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--gd-brass-light)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="175" r="70" fill="url(#ob-licht)" className="ob-m-licht" />
      {linien.map((d, i) => (
        <Strich key={i} d={d} i={i} klasse={i >= 7 ? "is-messing" : ""} />
      ))}
      <path d="M186 158 L214 158 L208 168 L192 168 Z" className="ob-m-lampe" />
      {/* Maßstab: unser Anspruch */}
      <g className="ob-m-massstab">
        <line x1="60" y1="365" x2="340" y2="365" />
        {Array.from({ length: 15 }, (_, i) => (
          <line key={i} x1={60 + i * 20} y1="365" x2={60 + i * 20} y2={i % 5 === 0 ? 352 : 358} style={{ animationDelay: `${1.6 + i * 0.04}s` }} />
        ))}
      </g>
    </svg>
  );
}

/** 2 · Innovation und Unternehmen 4.0: Leiterbahnen zeichnen sich, Signale laufen zum Chip „4.0“. */
function MotivInnovation() {
  const bahnen = [
    "M40 120 L120 120 L150 150",
    "M40 200 L150 200",
    "M40 280 L120 280 L150 250",
    "M360 120 L280 120 L250 150",
    "M360 200 L250 200",
    "M360 280 L280 280 L250 250",
    "M200 40 L200 150",
    "M200 360 L200 250",
    "M120 40 L120 90 L170 140",
    "M280 360 L280 310 L230 260",
  ];
  return (
    <svg viewBox="0 0 400 400" className="ob-m ob-m-innovation" aria-hidden="true">
      {bahnen.map((d, i) => (
        <g key={i}>
          <Strich d={d} i={i} />
          <path d={d} pathLength={1} className="ob-m-signal" style={{ animationDelay: `${1.6 + i * 0.37}s` }} />
        </g>
      ))}
      {[
        [40, 120], [40, 200], [40, 280], [360, 120], [360, 200], [360, 280], [200, 40], [200, 360], [120, 40], [280, 360],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5" className="ob-m-knoten" style={{ animationDelay: `${0.9 + i * 0.06}s` }} />
      ))}
      <g className="ob-m-chip">
        <rect x="150" y="150" width="100" height="100" rx="6" />
        <rect x="164" y="164" width="72" height="72" rx="3" className="ob-m-chip-innen" />
        <text x="200" y="208" textAnchor="middle">4.0</text>
      </g>
    </svg>
  );
}

/** 3 · Team und Miteinander: verstreute Punkte finden zum Kreis, verbinden sich und drehen gemeinsam. */
function MotivTeam() {
  const n = 8;
  const start = [
    [-150, -120], [130, -160], [170, 40], [90, 170], [-60, 180], [-180, 60], [-170, -40], [20, -190],
  ];
  const punkte = Array.from({ length: n }, (_, i) => {
    const w = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [200 + Math.cos(w) * 120, 200 + Math.sin(w) * 120] as const;
  });
  return (
    <svg viewBox="0 0 400 400" className="ob-m ob-m-team" aria-hidden="true">
      <g className="ob-m-kreis">
        {punkte.map(([x, y], i) => {
          const [nx, ny] = punkte[(i + 1) % n];
          return <path key={`l${i}`} d={`M${x} ${y} L${nx} ${ny}`} pathLength={1} className="ob-m-strich is-band" style={{ animationDelay: `${1.7 + i * 0.08}s` }} />;
        })}
        {punkte.map(([x, y], i) =>
          i % 2 === 0 ? (
            <path key={`q${i}`} d={`M${x} ${y} L200 200`} pathLength={1} className="ob-m-strich is-speiche" style={{ animationDelay: `${2.2 + i * 0.06}s` }} />
          ) : null
        )}
        {punkte.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g
              className="ob-m-person"
              style={{ "--dx": `${start[i][0]}px`, "--dy": `${start[i][1]}px`, animationDelay: `${0.15 + i * 0.07}s` } as React.CSSProperties}
            >
              <circle r="15" />
              <circle r="5" cy="-2" className="ob-m-kopf" />
            </g>
          </g>
        ))}
      </g>
      <circle cx="200" cy="200" r="22" className="ob-m-mitte" />
    </svg>
  );
}

/** 4 · Generationen: Jahresringe wachsen nach außen, eine Welle trägt sie weiter. */
function MotivGenerationen() {
  const ringe = [34, 62, 92, 124, 158];
  return (
    <svg viewBox="0 0 400 400" className="ob-m ob-m-generationen" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <circle key={`w${i}`} cx="200" cy="200" r="170" className="ob-m-welle" style={{ animationDelay: `${2 + i * 1.6}s` }} />
      ))}
      {ringe.map((r, i) => (
        <circle key={r} cx="200" cy="200" r={r} pathLength={1} className={`ob-m-ring${i % 2 ? " is-messing" : ""}`} style={{ animationDelay: `${0.2 + i * 0.32}s` }} />
      ))}
      <circle cx="200" cy="200" r="9" className="ob-m-kern" />
      {/* Weitergabe: Punkte wandern von Ring zu Ring nach außen */}
      {ringe.map((r, i) => (
        <circle key={`p${r}`} cx={200 + r * Math.cos(-0.6 + i * 0.25)} cy={200 + r * Math.sin(-0.6 + i * 0.25)} r="4.5" className="ob-m-generation" style={{ animationDelay: `${0.5 + i * 0.32}s` }} />
      ))}
    </svg>
  );
}

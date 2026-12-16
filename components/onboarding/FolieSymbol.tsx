"use client";

import type { ReactNode } from "react";
import type { OnboardingFolie } from "@/lib/onboarding/typen";

/**
 * Animiertes Linien-Symbol je Folie (Grundregeln bis „Die Schlutte“): passend zum Thema über Stichworte in
 * Eyebrow und Titel gewählt, zeichnet sich beim Erscheinen selbst und bewegt sich danach leise weiter
 * (Uhrzeiger, Glocke, Zahnrad …). Styles: styles/onboarding.css, .ob-s*.
 */

export type SymbolArt =
  | "rakete" | "uhr" | "kalender" | "lupe" | "diamant" | "funkeln" | "person" | "glocke" | "auto" | "schluessel"
  | "handy" | "kacheln" | "zahnrad" | "pinsel" | "kiste" | "werkzeug" | "dokument" | "sprechblase" | "haken";

const REGELN: [RegExp, SymbolArt][] = [
  [/Geschafft|Los geht/i, "rakete"],
  [/Arbeitszeit|Pünktlich/i, "uhr"],
  [/Urlaub|Abwesenheit|Krank/i, "kalender"],
  [/Kontrolle|Abnahme/i, "lupe"],
  [/Perfektion|Qualität/i, "diamant"],
  [/Ordnung|Sauberkeit|Bankraum/i, "funkeln"],
  [/Verhalten|Konto/i, "person"],
  [/Melden|News|Feedback/i, "glocke"],
  [/KFZ/i, "auto"],
  [/Firmeneigentum|Login|Anmelden/i, "schluessel"],
  [/Handy|Visitenkarte/i, "handy"],
  [/Startseite|Navigation|Vorlagen/i, "kacheln"],
  [/Maschinen|CNC|PandaCAD|Konstruktion/i, "zahnrad"],
  [/Oberfläche|Lack/i, "pinsel"],
  [/Verpackung|Palette|Warenbestand|Bestellliste|Einkauf/i, "kiste"],
  [/Werkstatt|Montage/i, "werkzeug"],
  [/Auftrag|Vertrieb|Auslagen|Beleg|Büro/i, "dokument"],
  [/Gerda/i, "sprechblase"],
];

export function symbolFuer(folie: OnboardingFolie): SymbolArt {
  if (folie.art === "bestaetigung") return "haken";
  const text = `${"eyebrow" in folie ? folie.eyebrow : ""} ${folie.titel}`;
  for (const [muster, art] of REGELN) if (muster.test(text)) return art;
  return folie.art === "dos-donts" ? "diamant" : "funkeln";
}

/** Strich, der sich zeichnet; i = Reihenfolge. */
function S({ d, i, k = "" }: { d: string; i: number; k?: string }) {
  return <path d={d} pathLength={1} className={`ob-s-strich ${k}`} style={{ animationDelay: `${0.25 + i * 0.14}s` }} />;
}
function K({ cx, cy, r, i, k = "" }: { cx: number; cy: number; r: number; i: number; k?: string }) {
  return <circle cx={cx} cy={cy} r={r} pathLength={1} className={`ob-s-strich ${k}`} style={{ animationDelay: `${0.25 + i * 0.14}s` }} />;
}

const SYMBOLE: Record<SymbolArt, () => ReactNode> = {
  uhr: () => (
    <>
      <K cx={24} cy={24} r={18} i={0} />
      {[0, 90, 180, 270].map((w, i) => (
        <path key={w} d="M24 8.5 V11.5" transform={`rotate(${w} 24 24)`} pathLength={1} className="ob-s-strich" style={{ animationDelay: `${0.5 + i * 0.08}s` }} />
      ))}
      <S d="M24 24 H31" i={4} />
      <g className="ob-s-zeiger"><S d="M24 24 V12" i={5} k="is-messing" /></g>
      <circle cx="24" cy="24" r="1.6" className="ob-s-punkt" />
    </>
  ),
  kalender: () => (
    <>
      <S d="M8 12 H40 V40 H8 Z" i={0} />
      <S d="M8 19 H40" i={1} />
      <S d="M16 7 V14 M32 7 V14" i={2} />
      <S d="M17 30 L22 35 L31 25" i={4} k="is-messing ob-s-pop" />
    </>
  ),
  lupe: () => (
    <g className="ob-s-schwenk">
      <K cx={21} cy={21} r={12} i={0} />
      <S d="M30 30 L40 40" i={1} k="is-messing" />
      <S d="M15 17 A7 7 0 0 1 21 13" i={2} k="ob-s-glanzlinie" />
    </g>
  ),
  diamant: () => (
    <>
      <S d="M14 10 H34 L42 20 L24 40 L6 20 Z" i={0} />
      <S d="M6 20 H42" i={1} />
      <S d="M14 10 L19 20 L24 40 L29 20 L34 10" i={2} k="is-messing" />
      <path d="M36 6 L37 9 L40 10 L37 11 L36 14 L35 11 L32 10 L35 9 Z" className="ob-s-funke" />
    </>
  ),
  funkeln: () => (
    <>
      <S d="M24 8 L27 21 L40 24 L27 27 L24 40 L21 27 L8 24 L21 21 Z" i={0} k="is-messing" />
      <path d="M39 7 L40 11 L44 12 L40 13 L39 17 L38 13 L34 12 L38 11 Z" className="ob-s-funke" />
      <path d="M10 33 L11 36 L14 37 L11 38 L10 41 L9 38 L6 37 L9 36 Z" className="ob-s-funke is-spaet" />
    </>
  ),
  person: () => (
    <>
      <K cx={24} cy={16} r={7} i={0} />
      <S d="M10 41 C10 32 16 27 24 27 C32 27 38 32 38 41" i={1} />
      <S d="M33 14 L36 17 L42 10" i={3} k="is-messing ob-s-pop" />
    </>
  ),
  glocke: () => (
    <g className="ob-s-schwingen">
      <S d="M13 34 V22 A11 11 0 0 1 35 22 V34 L38 38 H10 Z" i={0} />
      <S d="M21 42 A3 3 0 0 0 27 42" i={1} k="is-messing" />
      <S d="M24 8 V11" i={2} />
    </g>
  ),
  auto: () => (
    <g className="ob-s-fahren">
      <S d="M5 32 V25 L11 16 H35 L42 25 V32 H5" i={0} />
      <S d="M13 25 L16 19 H31 L35 25 Z" i={1} />
      <K cx={14} cy={33} r={4} i={2} k="is-messing" />
      <K cx={33} cy={33} r={4} i={3} k="is-messing" />
    </g>
  ),
  schluessel: () => (
    <g className="ob-s-drehen">
      <K cx={15} cy={24} r={8} i={0} />
      <S d="M23 24 H42 M36 24 V30 M41 24 V29" i={1} k="is-messing" />
      <circle cx="15" cy="24" r="2" className="ob-s-punkt" />
    </g>
  ),
  handy: () => (
    <>
      <S d="M16 6 H32 Q34 6 34 8 V40 Q34 42 32 42 H16 Q14 42 14 40 V8 Q14 6 16 6 Z" i={0} />
      <S d="M21 37 H27" i={1} />
      <g className="ob-s-wellen">
        <path d="M19 20 A7 7 0 0 1 29 20" className="ob-s-welle" />
        <path d="M16 16 A11 11 0 0 1 32 16" className="ob-s-welle is-2" />
      </g>
      <circle cx="24" cy="24" r="1.8" className="ob-s-punkt" />
    </>
  ),
  kacheln: () => (
    <>
      {[[8, 8], [26, 8], [8, 26], [26, 26]].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="14" height="14" rx="2" className={`ob-s-kachel${i === 1 ? " is-messing" : ""}`} style={{ animationDelay: `${0.3 + i * 0.12}s, ${1.6 + i * 0.5}s` }} />
      ))}
    </>
  ),
  zahnrad: () => (
    <g className="ob-s-rotieren">
      <K cx={24} cy={24} r={11} i={0} />
      <K cx={24} cy={24} r={4} i={1} k="is-messing" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d="M24 8 V13" transform={`rotate(${i * 45} 24 24)`} pathLength={1} className="ob-s-strich" style={{ animationDelay: `${0.5 + i * 0.05}s` }} />
      ))}
    </g>
  ),
  pinsel: () => (
    <>
      <g className="ob-s-malen">
        <S d="M33 5 L43 15 L28 30 L18 20 Z" i={0} />
        <S d="M18 20 L28 30 L23 35 L13 25 Z" i={1} k="is-messing" />
      </g>
      <S d="M5 43 Q12 37 19 43 T33 43" i={3} k="is-messing ob-s-farbe" />
    </>
  ),
  kiste: () => (
    <g className="ob-s-heben">
      <S d="M8 16 L24 8 L40 16 V34 L24 42 L8 34 Z" i={0} />
      <S d="M8 16 L24 24 L40 16 M24 24 V42" i={1} />
      <S d="M16 12 L32 20 V27" i={2} k="is-messing" />
    </g>
  ),
  werkzeug: () => (
    <>
      <g className="ob-s-klopfen">
        <S d="M7 15 L18 8 L24 15 L13 22 Z" i={0} k="is-messing" />
        <S d="M19 18 L39 38" i={1} />
      </g>
      <S d="M30 9 A6 6 0 1 0 38 17 L42 21" i={2} />
    </>
  ),
  dokument: () => (
    <>
      <S d="M12 6 H30 L38 14 V42 H12 Z" i={0} />
      <S d="M30 6 V14 H38" i={1} />
      <S d="M18 22 H32" i={2} k="is-messing" />
      <S d="M18 28 H32" i={3} />
      <S d="M18 34 H26" i={4} />
    </>
  ),
  sprechblase: () => (
    <>
      <S d="M8 10 H40 V32 H22 L14 40 V32 H8 Z" i={0} />
      {[17, 24, 31].map((x, i) => (
        <circle key={x} cx={x} cy="21" r="2" className="ob-s-tippen" style={{ animationDelay: `${1.2 + i * 0.18}s` }} />
      ))}
    </>
  ),
  rakete: () => (
    <g className="ob-s-schweben">
      <S d="M24 5 C30.4 9.8 33.6 16.8 33.2 25.8 L38 31.6 L36.8 39.6 L30.2 35.6 H17.8 L11.2 39.6 L10 31.6 L14.8 25.8 C14.4 16.8 17.6 9.8 24 5 Z" i={0} />
      <K cx={24} cy={19} r={3.6} i={1} k="is-messing" />
      <path d="M20.8 39 L24 45 L27.2 39" className="ob-s-flamme" />
    </g>
  ),
  haken: () => (
    <>
      <K cx={24} cy={24} r={18} i={0} />
      <S d="M15 25 L21 31 L33 18" i={2} k="is-messing" />
    </>
  ),
};

export function FolieSymbol({ art }: { art: SymbolArt }) {
  return (
    <svg viewBox="0 0 48 48" className={`ob-s ob-s-${art}`} aria-hidden="true">
      {SYMBOLE[art]()}
    </svg>
  );
}

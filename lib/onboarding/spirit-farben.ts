/**
 * Farben des Intros „Grabner Spirit“ als RGB für das Canvas (Werte = Tokens in styles/tokens.css).
 * Polarlicht in Salbei, Messing und Sand über dunklem Grund (Prototyp ../Onboarding/grabner-spirit-prototyp.html),
 * daraus sinken Nebelschwaden, aus denen der Schriftzug entsteht.
 */

export type Rgb = readonly [number, number, number];

export const SPIRIT_FARBEN = {
  /** --gd-sage #8FB38A */
  salbei: [143, 179, 138],
  /** --gd-sage-deep #6E9C8E */
  salbeiTief: [110, 156, 142],
  /** --gd-brass-light #C9A86A */
  messing: [201, 168, 106],
  /** --gd-brass-soft #E8D5A8 */
  sand: [232, 213, 168],
  /** --gd-bone #FBF9F4 – Grundton des Nebels */
  bone: [251, 249, 244],
} as const satisfies Record<string, Rgb>;

/** Polarlicht-Bänder: Grundhöhe, Amplitude, Frequenz, Geschwindigkeit, Phase, Höhe, Deckkraft (wie Prototyp). */
export const SPIRIT_BAENDER = [
  { c: SPIRIT_FARBEN.salbei, base: 0.2, amp: 0.07, f: 2.1, s: 0.18, ph: 0, h: 0.3, a: 0.85 },
  { c: SPIRIT_FARBEN.messing, base: 0.27, amp: 0.06, f: 1.6, s: -0.13, ph: 1.7, h: 0.26, a: 0.75 },
  { c: SPIRIT_FARBEN.salbeiTief, base: 0.15, amp: 0.05, f: 2.8, s: 0.22, ph: 3.1, h: 0.24, a: 0.7 },
  { c: SPIRIT_FARBEN.sand, base: 0.32, amp: 0.04, f: 1.2, s: 0.09, ph: 4.4, h: 0.18, a: 0.5 },
] as const;

export type SpiritBand = (typeof SPIRIT_BAENDER)[number];

/** y-Position (0–1) eines Bandes an Stelle u (0–1) zur Zeit t (s). */
export function bandY(b: SpiritBand, u: number, t: number): number {
  return b.base + b.amp * Math.sin(u * b.f * Math.PI + t * b.s + b.ph) + 0.025 * Math.sin(u * 7.3 + t * 0.4 + b.ph * 2);
}

/**
 * Zeitplan in Sekunden: Nebelschwaden sinken aus dem Polarlicht, verdichten sich um den Schriftzug
 * (nebelAb → nebelDicht), die Schrift wird aus dem wirbelnden Nebel scharf (titelAb → titel), danach lichtet sich der Nebel.
 */
export const SPIRIT_ZEITEN = {
  nebelAb: 0.6,
  nebelDicht: 6.2,
  titelAb: 4.4,
  titel: 8.8,
  eyebrow: 9.4,
  werteAb: 9.9,
  werteAbstand: 0.35,
  nebelLichten: 8.6,
  ende: 12,
} as const;

/** Anzahl Nebelschwaden: dicht genug für den Schriftzug, sparsam fürs iPhone. */
export function anzahlSchwaden(breite: number, kerne: number | undefined): number {
  const schwach = (kerne ?? 8) <= 4;
  if (breite < 600) return schwach ? 22 : 32;
  return schwach ? 34 : 52;
}

const glatt = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

/**
 * Wie die Schrift aus dem Nebel kommt (für den SVG-Filter am Titel): Verzerrung durch Rauschen (px), Unschärfe (px)
 * und Deckkraft zur Zeit t. Vor titelAb unsichtbar und stark verwirbelt, ab `titel` gestochen scharf.
 */
export function nebelVerlauf(t: number): { verzerrung: number; unschaerfe: number; deckkraft: number } {
  const p = glatt((t - SPIRIT_ZEITEN.titelAb) / (SPIRIT_ZEITEN.titel - SPIRIT_ZEITEN.titelAb));
  return {
    verzerrung: 170 * (1 - p) ** 1.1,
    unschaerfe: 11 * (1 - p) ** 1.8,
    deckkraft: Math.min(1, p * 2.6),
  };
}

/** Dichte des Nebels (0–1) zur Zeit t: zieht auf, steht dicht um die Schrift, lichtet sich auf einen leisen Rest. */
export function nebelDichte(t: number): number {
  const auf = glatt((t - SPIRIT_ZEITEN.nebelAb) / (SPIRIT_ZEITEN.nebelDicht - SPIRIT_ZEITEN.nebelAb));
  // Nebel ist nur der Aufbau: nach dem Schriftzug löst er sich ganz auf, übrig bleibt das Polarlicht
  const ab = glatt((t - SPIRIT_ZEITEN.nebelLichten) / 3);
  return auf * (1 - ab);
}

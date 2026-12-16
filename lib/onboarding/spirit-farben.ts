/**
 * Farben des Intros „Grabner Spirit“ als RGB für das Canvas (Werte = Tokens in styles/tokens.css).
 * Polarlicht in Salbei, Messing und Sand über dunklem Grund – 1:1 aus ../Onboarding/grabner-spirit-prototyp.html.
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
  /** --gd-bone #FBF9F4 – Zielfarbe der Partikel im Schriftzug */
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

/** Zeitplan in Sekunden: Schrift wird erst scharf, wenn die Partikel aus dem Polarlicht angekommen sind. */
export const SPIRIT_ZEITEN = { titel: 5.4, eyebrow: 6.6, werteAb: 7.1, werteAbstand: 0.35, ende: 9.4, partikelAusblenden: 5.9 } as const;

/** Höchstzahl Partikel: stark genug für den Schriftzug, schwach genug fürs iPhone. */
export function maxPartikel(breite: number, kerne: number | undefined): number {
  const schwach = (kerne ?? 8) <= 4;
  if (breite < 600) return schwach ? 1400 : 2600;
  return schwach ? 2600 : 5200;
}

/** Gleichmäßig ausdünnen (jeder n-te Punkt), Reihenfolge bleibt. */
export function duenneAus<T>(punkte: readonly T[], max: number): T[] {
  if (punkte.length <= max) return [...punkte];
  const schritt = punkte.length / max;
  return Array.from({ length: max }, (_, i) => punkte[Math.floor(i * schritt)]);
}

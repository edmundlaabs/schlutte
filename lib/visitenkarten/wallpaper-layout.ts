/**
 * QR-Wallpaper B2.3 „Lack vollflächig“: Maße und reine Berechnungen.
 * Ohne Server-Abhängigkeiten, damit die Tests sie direkt prüfen können.
 *
 * Basismaße für 1290 × 2796 (iPhone); andere Größen proportional zur Breite (Android 1440 × 3200).
 * Freie Zonen: oben 0–640 (Uhrzeit, Datum), unten ab 2380 (Mitteilungen, Taschenlampe, Kamera).
 */
import QRCode from "qrcode";
import type { BrandConfig } from "./brands.ts";
import type { Geraet } from "./finishes.ts";
import { QR_OPTIONEN, qrInhalt } from "./qr.ts";

/** Basismaße (1290 × 2796), Werte laut LIESMICH des Grafik-Pakets. */
export const WALLPAPER = {
  breite: 1290,
  hoehe: 2796,
  rand: 96,
  logoOben: 830,
  logoHoehe: 48,
  /** Overline (Position): 48 px, Zeilenhöhe 1,2, Versalien, Laufweite +12 px */
  overlineOben: 1000,
  overline: 48,
  overlineZeile: 1.2,
  overlineSperrung: 12,
  /** Name: 28 px unter der Overline, 140 px, Zeilenhöhe 1,08, zweizeilig */
  nameAbstand: 28,
  name: 140,
  nameZeile: 1.08,
  /** QR inkl. 4 Module Ruhezone; Module bündig mit x = rand */
  qrGroesse: 640,
  qrOben: 1440,
  /** Kurzadresse */
  adresseOben: 2120,
  adresse: 26,
  freiObenBis: 640,
  freiUntenAb: 2380,
} as const;

export const GROESSEN: Record<Geraet, { breite: number; hoehe: number }> = {
  iphone: { breite: 1290, hoehe: 2796 },
  android: { breite: 1440, hoehe: 3200 },
};

export type Masse = { -readonly [K in keyof typeof WALLPAPER]: number } & { faktor: number };

/** Maße für das Gerät: alles proportional zur Breite, die Höhe ist die echte Bildhöhe. */
export function masse(geraet: Geraet): Masse {
  const g = GROESSEN[geraet];
  const faktor = g.breite / WALLPAPER.breite;
  const m = { faktor } as Masse;
  for (const [k, v] of Object.entries(WALLPAPER) as [keyof typeof WALLPAPER, number][]) {
    m[k] = k === "overlineZeile" || k === "nameZeile" ? v : v * faktor;
  }
  m.breite = g.breite;
  m.hoehe = g.hoehe;
  return m;
}

/** Bereich hinter Logo, Text und QR-Code (Basismaße) – hier misst die App die Helligkeit eines Hintergrundbilds. */
export const MESSBEREICH = { links: 96, oben: 830, breite: 1290 - 2 * 96, hoehe: 2160 - 830 } as const;

// ─── Kontrast (WCAG) ─────────────────────────────────────────────────────────

export const DUNKEL = "#080808";
export const HELL = "#FFFFFF";

function kanal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Relative Leuchtdichte (WCAG) aus #RRGGBB. */
export function luminanz(hex: string): number {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return 0.2126 * kanal((n >> 16) & 255) + 0.7152 * kanal((n >> 8) & 255) + 0.0722 * kanal(n & 255);
}

export function kontrast(l1: number, l2: number): number {
  const [a, b] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (a + 0.05) / (b + 0.05);
}

/** Schrift- und QR-Farbe mit dem besseren Kontrast zur Fläche: fast schwarz (#080808) oder weiß. */
export function besteFarbe(flaecheLuminanz: number): typeof DUNKEL | typeof HELL {
  return kontrast(flaecheLuminanz, luminanz(DUNKEL)) >= kontrast(flaecheLuminanz, luminanz(HELL)) ? DUNKEL : HELL;
}

// ─── QR, Name, Logo ──────────────────────────────────────────────────────────

export type QrRaster = { module: number; modulGroesse: number; links: number; svg: string };

/**
 * QR-Code als SVG ohne Hintergrund (freistehend auf der Fläche).
 * `groesse` inkl. 4 Module Ruhezone; die Bildkante liegt 4 Module links von `rand`, damit die Module bündig stehen.
 */
export function wallpaperQr(slug: string, farbe: string, groesse: number = WALLPAPER.qrGroesse, rand: number = WALLPAPER.rand): QrRaster {
  const qr = QRCode.create(qrInhalt(slug), { errorCorrectionLevel: QR_OPTIONEN.errorCorrectionLevel });
  const n = qr.modules.size;
  const ruhe = QR_OPTIONEN.margin;
  const gesamt = n + 2 * ruhe;
  const modulGroesse = groesse / gesamt;
  let pfad = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(y, x)) pfad += `M${x + ruhe} ${y + ruhe}h1v1h-1z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${gesamt} ${gesamt}" width="${groesse}" height="${groesse}" shape-rendering="crispEdges">` +
    `<path fill="${farbe}" d="${pfad}"/></svg>`;
  return { module: n, modulGroesse, links: rand - ruhe * modulGroesse, svg };
}

/**
 * Schriftgröße des Namens (Basismaß): 140 px, bei langen Namen kleiner, damit jede Zeile in die Breite passt
 * und der Block nicht in den QR-Code läuft. ≈ 0,56 em je Zeichen (Mittelwert, großzügig).
 */
export function nameGroesse(vorname: string, nachname: string): number {
  const platz = WALLPAPER.breite - 2 * WALLPAPER.rand;
  const laengste = Math.max(vorname.length, nachname.length, 1);
  return Math.max(72, Math.min(WALLPAPER.name, Math.floor(platz / (laengste * 0.56))));
}

/** Einfarbige Logo-SVG (weiß oder fast schwarz) in die Wallpaper-Farbe umfärben. */
export function logoEinfaerben(svg: string, farbe: string): string {
  return svg.replace(/#fff(fff)?\b/gi, farbe).replace(/#080808\b/gi, farbe);
}

/** Kurzadresse unten (ohne URL): „Straße, PLZ Ort“; fehlt die Straße, nur der Ort. */
export function kurzadresse(b: BrandConfig): string | null {
  const ort = [b.plz, b.ort].filter(Boolean).join(" ");
  const teile = [b.strasse, ort].filter((z): z is string => Boolean(z));
  return teile.length ? teile.join(", ") : null;
}

export function wallpaperDateiname(slug: string, geraet: Geraet = "iphone"): string {
  return `wallpaper-${slug}-${geraet}.png`;
}

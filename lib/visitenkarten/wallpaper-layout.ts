/**
 * QR-Wallpaper BF2 (PNG 1290 × 2796, iPhone): Maße und reine Berechnungen.
 * Ohne Server-Abhängigkeiten, damit die Tests sie direkt prüfen können.
 *
 * Freie Zonen: oben 0–640 (Uhrzeit, Datum), unten ab ~2380 (Mitteilungen, Taschenlampe, Kamera).
 */
import QRCode from "qrcode";
import type { BrandConfig } from "./brands.ts";
import { QR_OPTIONEN, qrInhalt } from "./qr.ts";

export const WALLPAPER = {
  breite: 1290,
  hoehe: 2796,
  rand: 96,
  /** Schleier ab hier bis unten, 92 % Deckkraft */
  schleierAb: 760,
  schleierDeckkraft: 0.92,
  /** Overline (Position) */
  textOben: 880,
  overline: 48,
  /** Name, zweizeilig */
  name: 140,
  /** QR inkl. 4 Module Ruhezone; Module bündig mit x = rand */
  qrGroesse: 640,
  qrOben: 1330,
  /** Logo links, Kurzadresse rechts */
  fussOben: 2060,
  logoHoehe: 56,
  adresse: 36,
  freiObenBis: 640,
  freiUntenAb: 2380,
} as const;

export type WallpaperFarben = {
  /** Schleier (Fläche unter Text und Code) */
  schleier: string;
  /** Name, QR-Module, Logo */
  text: string;
  /** Overline, Adresse */
  text2: string;
  /** Grund ohne Hintergrundbild */
  grund: string;
};

/**
 * Farben aus dem Brand. Dunkle Brands ergeben einen invertierten Code (hell auf dunkel);
 * `hell` (oder `wallpaper.hellerSchleierErzwingen`) dreht auf hellen Schleier mit dunklem Code.
 */
export function wallpaperFarben(b: BrandConfig, hell = false): WallpaperFarben {
  const f = b.farben;
  const heller = hell || b.wallpaper.hellerSchleierErzwingen;
  if (b.dunkel && heller) return { schleier: f.text, text: f.grund, text2: f.flaeche, grund: f.grund };
  return { schleier: f.grund, text: f.text, text2: f.text2, grund: f.grund };
}

/** #RRGGBB + Deckkraft → rgba() */
export function rgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export type QrRaster = { module: number; modulGroesse: number; links: number; svg: string };

/**
 * QR-Code als SVG ohne Hintergrund (freistehend auf dem Schleier).
 * 640 px inkl. 4 Module Ruhezone; die Bildkante liegt 4 Module links von x = 96, damit die Module bündig stehen.
 */
export function wallpaperQr(slug: string, farbe: string): QrRaster {
  const qr = QRCode.create(qrInhalt(slug), { errorCorrectionLevel: QR_OPTIONEN.errorCorrectionLevel });
  const n = qr.modules.size;
  const rand = QR_OPTIONEN.margin;
  const gesamt = n + 2 * rand;
  const modulGroesse = WALLPAPER.qrGroesse / gesamt;
  let pfad = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(y, x)) pfad += `M${x + rand} ${y + rand}h1v1h-1z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${gesamt} ${gesamt}" width="${WALLPAPER.qrGroesse}" height="${WALLPAPER.qrGroesse}" shape-rendering="crispEdges">` +
    `<path fill="${farbe}" d="${pfad}"/></svg>`;
  return { module: n, modulGroesse, links: WALLPAPER.rand - rand * modulGroesse, svg };
}

/**
 * Schriftgröße des Namens: 140 px, bei langen Namen kleiner, damit jede Zeile in die Breite passt
 * und der Block nicht in den QR-Code läuft. Plex Sans ≈ 0,56 em je Zeichen (Mittelwert, großzügig).
 */
export function nameGroesse(vorname: string, nachname: string): number {
  const platz = WALLPAPER.breite - 2 * WALLPAPER.rand;
  const laengste = Math.max(vorname.length, nachname.length, 1);
  return Math.max(72, Math.min(WALLPAPER.name, Math.floor(platz / (laengste * 0.56))));
}

/** Weiße Logo-SVG (fill #fff) in die Wallpaper-Farbe umfärben. */
export function logoEinfaerben(svg: string, farbe: string): string {
  return svg.replace(/#fff(fff)?\b/gi, farbe);
}

export function wallpaperDateiname(slug: string, hell = false): string {
  return `wallpaper-${slug}${hell ? "-hell" : ""}.png`;
}

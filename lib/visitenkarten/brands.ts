/**
 * Brand-Konfiguration der Visitenkarten. Liegt bewusst im Code, nicht in der Datenbank:
 * Logo, Layout, Schrift und Farben hängen fest am Brand und sind im Admin nicht gestaltbar.
 * Reine Daten, ohne Server-Abhängigkeiten (auch in Client-Komponenten und Tests nutzbar).
 *
 * Offene Punkte sind mit `TODO: Brand-Unterlagen fehlen` markiert und zusätzlich in `offen` aufgeführt,
 * damit die Admin-Oberfläche sie anzeigen kann.
 */

import { LINK_TYPEN, type KartenLink } from "./links.ts";

export type BrandKey = "hoellental" | "grabner_design" | "grabner_projects";

export const BRAND_KEYS: readonly BrandKey[] = ["hoellental", "grabner_design", "grabner_projects"];

export type BrandFarben = {
  /** Seitenhintergrund */
  grund: string;
  /** Flächen (Buttons, Felder) */
  flaeche: string;
  /** Haarlinien */
  linie: string;
  /** Sekundärtext */
  text2: string;
  /** Primärtext */
  text: string;
};

export type BrandConfig = {
  key: BrandKey;
  /** Anzeigename in der Schlutte */
  name: string;
  /** Teil des Slugs, z. B. "grabner-design" */
  slugTeil: string;
  firma: string;
  strasse: string | null;
  plz: string | null;
  ort: string | null;
  /** ISO-Ländername für die vCard */
  land: string | null;
  /** Standard-Website der Karte (ohne Protokoll anzeigen, mit Protokoll verlinken) */
  website: string | null;
  /** Feste Social-Profile des Brands (Standard der Karte, je Karte überschreibbar); null = keins */
  instagram: string | null;
  linkedin: string | null;
  /** Logo-Dateien unter /public; null = Wortmarke als Text (Platzhalter) */
  logo: {
    aufDunkel: string | null;
    aufHell: string | null;
    wortmarke: string;
    /** Seitenverhältnis Breite/Höhe des Logos (für Layout ohne Sprung) */
    format: number;
  };
  schrift: {
    /** CSS font-family (erste Wahl) */
    familie: string;
    /** Rückfall, solange die Schriftdateien fehlen oder nicht ins Repo dürfen */
    rueckfall: string;
    /** Gewicht für kleine Texte */
    klein: number;
    /** Gewicht für den großen Namen */
    gross: number;
  };
  farben: BrandFarben;
  /** Dunkler Grund (helle Schrift) */
  dunkel: boolean;
  /** Eckenradius in px */
  radius: number;
  wallpaper: {
    /** Erzwingt einen hellen Schleier, falls Scanner den invertierten Code (hell auf dunkel) nicht lesen. */
    hellerSchleierErzwingen: boolean;
    /** Standard-Hintergrundbild unter /public, falls die Karte keins hat */
    standardHintergrund: string | null;
  };
  /** Fehlende Unterlagen (für Hinweise im Admin) */
  offen: string[];
};

const HOELLENTAL: BrandConfig = {
  key: "hoellental",
  name: "höllental",
  slugTeil: "hoellental",
  firma: "Studio höllental",
  strasse: "Tüchlinger Weg 1",
  plz: "79400",
  ort: "Kandern",
  land: "Deutschland",
  website: "https://www.hoellental.studio",
  instagram: "https://www.instagram.com/hoellental/",
  linkedin: "https://www.linkedin.com/company/studio-h%C3%B6llental/",
  logo: { aufDunkel: "/visitenkarten/hoellental.svg", aufHell: null, wortmarke: "höllental.", format: 613.65 / 121.33 },
  schrift: {
    // CI: höllental = PP Neue Montreal (lizenziert). Dateien im privaten Supabase-Speicher (schriften/), nicht im Repo;
    // ausgeliefert über /k/schrift/… (styles/visitenkarten.css) und fürs Wallpaper serverseitig.
    familie: "'PP Neue Montreal'",
    rueckfall: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif",
    klein: 400, // „Book“ – Light gibt es nicht
    gross: 400,
  },
  farben: { grund: "#080808", flaeche: "#222222", linie: "#606060", text2: "#D0D0D0", text: "#F0F0F0" },
  dunkel: true,
  radius: 0,
  wallpaper: { hellerSchleierErzwingen: false, standardHintergrund: null },
  offen: ["Standard-Hintergrund fürs Wallpaper"],
};

const GRABNER_DESIGN: BrandConfig = {
  key: "grabner_design",
  name: "Grabner Design",
  slugTeil: "grabner-design",
  firma: "Grabner Design GmbH",
  strasse: "Tüchlinger Weg 1",
  plz: "79400",
  ort: "Kandern",
  land: "Deutschland",
  website: "https://www.grabner.design",
  instagram: "https://www.instagram.com/grabnerdesign/",
  linkedin: "https://www.linkedin.com/company/grabner-design/",
  logo: { aufDunkel: "/visitenkarten/grabner-design.svg", aufHell: null, wortmarke: "Grabner Design", format: 566.93 / 155.01 },
  // TODO: Brand-Unterlagen fehlen – Schrift und Farben. Die Logos sind weiß, daher vorerst der dunkle Grund wie höllental.
  schrift: { familie: "'IBM Plex Sans'", rueckfall: "'Helvetica Neue', Arial, sans-serif", klein: 400, gross: 300 },
  farben: { grund: "#080808", flaeche: "#222222", linie: "#606060", text2: "#D0D0D0", text: "#F0F0F0" },
  dunkel: true,
  radius: 0,
  wallpaper: { hellerSchleierErzwingen: false, standardHintergrund: null },
  offen: ["Schrift", "Farben (vorerst dunkler Grund wie höllental)", "Standard-Hintergrund fürs Wallpaper"],
};

const GRABNER_PROJECTS: BrandConfig = {
  key: "grabner_projects",
  name: "grabner projects",
  slugTeil: "grabner-projects",
  // TODO: Brand-Unterlagen fehlen – Firmierung, Straße und PLZ in Basel.
  firma: "grabner projects",
  strasse: null,
  plz: null,
  ort: "Basel",
  land: "Schweiz",
  website: "https://www.grabner-projects.ch",
  instagram: null,
  linkedin: null,
  logo: { aufDunkel: "/visitenkarten/grabner-projects.svg", aufHell: null, wortmarke: "grabner projects", format: 206.55 / 26.31 },
  // TODO: Brand-Unterlagen fehlen – Schrift und Farben. Die Logos sind weiß, daher vorerst der dunkle Grund wie höllental.
  schrift: { familie: "'IBM Plex Sans'", rueckfall: "'Helvetica Neue', Arial, sans-serif", klein: 400, gross: 300 },
  farben: { grund: "#080808", flaeche: "#222222", linie: "#606060", text2: "#D0D0D0", text: "#F0F0F0" },
  dunkel: true,
  radius: 0,
  wallpaper: { hellerSchleierErzwingen: false, standardHintergrund: null },
  offen: ["Firmierung", "Straße und PLZ in Basel (bis dahin ohne „Route“)", "Schrift", "Farben (vorerst dunkler Grund wie höllental)", "Standard-Hintergrund fürs Wallpaper"],
};

export const BRANDS: Readonly<Record<BrandKey, BrandConfig>> = {
  hoellental: HOELLENTAL,
  grabner_design: GRABNER_DESIGN,
  grabner_projects: GRABNER_PROJECTS,
};

export function isBrandKey(value: unknown): value is BrandKey {
  return typeof value === "string" && (BRAND_KEYS as readonly string[]).includes(value);
}

export function brand(key: BrandKey): BrandConfig {
  return BRANDS[key];
}

/** „Tüchlinger Weg 1, 79400 Kandern“ – nur vorhandene Teile. */
export function kurzAdresse(b: BrandConfig): string {
  const ort = [b.plz, b.ort].filter(Boolean).join(" ");
  return [b.strasse, ort].filter(Boolean).join(", ");
}

/** Hat der Brand eine vollständige Adresse (für „Route“)? */
export function hatAdresse(b: BrandConfig): boolean {
  return Boolean(b.strasse && b.plz && b.ort);
}

/** Website ohne Protokoll, „www.“ und Schrägstrich am Ende, z. B. „hoellental.studio“. */
export function websiteAnzeige(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
}

/** Social Links der Karte; fehlt einer, greift das feste Profil des Brands. */
export function wirksameLinks(b: BrandConfig, links: KartenLink[]): KartenLink[] {
  const out: KartenLink[] = [];
  for (const t of LINK_TYPEN) {
    const eigen = links.find((l) => l.typ === t.typ);
    const standard = b[t.typ];
    if (eigen) out.push(eigen);
    else if (standard) out.push({ typ: t.typ, label: t.label, url: standard });
  }
  return out;
}

/** Logo-Leiste unten auf jeder Karte: alle Brands, in fester Reihenfolge. */
export const LOGO_LEISTE: readonly BrandKey[] = BRAND_KEYS;

/** Route: Apple Maps auf Apple-Geräten, sonst Google Maps. */
export function routenLinks(b: BrandConfig): { apple: string; google: string } | null {
  if (!hatAdresse(b)) return null;
  const q = encodeURIComponent(`${b.firma}, ${kurzAdresse(b)}`);
  return {
    apple: `https://maps.apple.com/?q=${q}`,
    google: `https://www.google.com/maps/search/?api=1&query=${q}`,
  };
}

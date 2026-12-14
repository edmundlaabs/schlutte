/**
 * Auswertung der Zählung (nur zusammengefasste Zahlen). Reine Funktionen, ohne Server-Abhängigkeiten.
 */
import type { BrandKey } from "./brands.ts";
import type { Quelle } from "./url.ts";
import type { EventTyp } from "./zaehlung.ts";

export type Zeile = { kartenId: string; tag: string; typ: EventTyp; quelle: Quelle; anzahl: number };
export type KartenInfo = { id: string; brand: BrandKey; inhaberId: string; inhaber: string; extern: boolean; slug: string; aktiv: boolean };

export type Summen = { aufrufe: number; kontakte: number; wallet: number; quelle: Record<Quelle, number> };

const leer = (): Summen => ({ aufrufe: 0, kontakte: 0, wallet: 0, quelle: { qr: 0, nfc: 0, link: 0 } });

function addiere(s: Summen, z: Zeile) {
  if (z.typ === "view") {
    s.aufrufe += z.anzahl;
    s.quelle[z.quelle] += z.anzahl;
  } else if (z.typ === "vcard_download") s.kontakte += z.anzahl;
  else s.wallet += z.anzahl;
}

export type Filter = { brand?: BrandKey | null; art?: "mitarbeiter" | "extern" | null };

export type Auswertung = {
  gesamt: Summen;
  verlauf: { tag: string; aufrufe: number; kontakte: number }[];
  jeKarte: (KartenInfo & Summen)[];
  jeInhaber: { inhaberId: string; inhaber: string; extern: boolean; karten: number; summen: Summen }[];
  jeBrand: { brand: BrandKey; karten: number; summen: Summen }[];
};

/** ISO-Tage von bis (inklusive). */
export function tage(von: string, bis: string): string[] {
  const out: string[] = [];
  const d = new Date(`${von}T00:00:00Z`);
  const ende = new Date(`${bis}T00:00:00Z`);
  while (d <= ende && out.length < 1000) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function werteAus(zeilen: Zeile[], karten: KartenInfo[], von: string, bis: string, f: Filter = {}): Auswertung {
  const passend = karten.filter((k) => (!f.brand || k.brand === f.brand) && (!f.art || (f.art === "extern") === k.extern));
  const ids = new Set(passend.map((k) => k.id));
  const z = zeilen.filter((r) => ids.has(r.kartenId) && r.tag >= von && r.tag <= bis);

  const gesamt = leer();
  const jeKarteMap = new Map(passend.map((k) => [k.id, leer()]));
  const proTag = new Map(tage(von, bis).map((t) => [t, { aufrufe: 0, kontakte: 0 }]));
  for (const r of z) {
    addiere(gesamt, r);
    addiere(jeKarteMap.get(r.kartenId)!, r);
    const t = proTag.get(r.tag);
    if (t) {
      if (r.typ === "view") t.aufrufe += r.anzahl;
      if (r.typ === "vcard_download") t.kontakte += r.anzahl;
    }
  }

  const jeKarte = passend.map((k) => ({ ...k, ...jeKarteMap.get(k.id)! }));

  const inhaberMap = new Map<string, { inhaberId: string; inhaber: string; extern: boolean; karten: number; summen: Summen }>();
  const brandMap = new Map<BrandKey, { brand: BrandKey; karten: number; summen: Summen }>();
  for (const k of jeKarte) {
    const i = inhaberMap.get(k.inhaberId) ?? { inhaberId: k.inhaberId, inhaber: k.inhaber, extern: k.extern, karten: 0, summen: leer() };
    const b = brandMap.get(k.brand) ?? { brand: k.brand, karten: 0, summen: leer() };
    for (const ziel of [i, b]) {
      ziel.karten++;
      ziel.summen.aufrufe += k.aufrufe;
      ziel.summen.kontakte += k.kontakte;
      ziel.summen.wallet += k.wallet;
      for (const q of ["qr", "nfc", "link"] as const) ziel.summen.quelle[q] += k.quelle[q];
    }
    inhaberMap.set(k.inhaberId, i);
    brandMap.set(k.brand, b);
  }

  const nachAufrufen = <T extends { aufrufe: number; kontakte: number }>(a: T, b: T) => b.aufrufe - a.aufrufe || b.kontakte - a.kontakte;
  return {
    gesamt,
    verlauf: [...proTag.entries()].map(([tag, v]) => ({ tag, ...v })),
    jeKarte: jeKarte.sort(nachAufrufen),
    jeInhaber: [...inhaberMap.values()].sort((a, b) => nachAufrufen(a.summen, b.summen)),
    jeBrand: [...brandMap.values()].sort((a, b) => nachAufrufen(a.summen, b.summen)),
  };
}

/** Verlauf zu Wochen bündeln (ab ca. 90 Tagen besser lesbar). Schlüssel = erster Tag der Gruppe. */
export function buendle(verlauf: Auswertung["verlauf"], groesse: number): Auswertung["verlauf"] {
  if (groesse <= 1) return verlauf;
  const out: Auswertung["verlauf"] = [];
  for (let i = 0; i < verlauf.length; i += groesse) {
    const teil = verlauf.slice(i, i + groesse);
    out.push({ tag: teil[0].tag, aufrufe: teil.reduce((n, x) => n + x.aufrufe, 0), kontakte: teil.reduce((n, x) => n + x.kontakte, 0) });
  }
  return out;
}

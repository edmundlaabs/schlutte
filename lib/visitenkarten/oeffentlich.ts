/**
 * Öffentliche Sicht einer Karte (Ergebnis von public.visitenkarte_public) – reine Typen und Parser.
 */
import { isBrandKey, type BrandKey } from "./brands.ts";
import { leseLinks, type KartenLink } from "./links.ts";

export type OeffentlicheKarte =
  | { aktiv: false; brand: BrandKey; slug: string }
  | {
      aktiv: true;
      slug: string;
      brand: BrandKey;
      vorname: string;
      nachname: string;
      position: string | null;
      telefon: string | null;
      mobil: string | null;
      email: string | null;
      website: string | null;
      links: KartenLink[];
      hatFoto: boolean;
      /** Zeitstempel der letzten Änderung (für den Foto-Cache) */
      stand: string;
    };

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function leseOeffentlicheKarte(raw: unknown): OeffentlicheKarte | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isBrandKey(r.brand) || typeof r.slug !== "string") return null;
  if (r.aktiv !== true) return { aktiv: false, brand: r.brand, slug: r.slug };
  return {
    aktiv: true,
    slug: r.slug,
    brand: r.brand,
    vorname: text(r.vorname) ?? "",
    nachname: text(r.nachname) ?? "",
    position: text(r.position),
    telefon: text(r.telefon),
    mobil: text(r.mobil),
    email: text(r.email),
    website: text(r.website),
    links: leseLinks(r.links),
    hatFoto: r.hat_foto === true,
    stand: typeof r.stand === "string" ? r.stand : "",
  };
}

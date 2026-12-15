import { BRANDS, wirksameLinks, type BrandKey } from "./brands.ts";
import type { KartenLink } from "./links.ts";
import { vcardDateiname } from "./slug.ts";
import { kartenUrl } from "./url.ts";
import { baueVCard } from "./vcard.ts";

/** HTTP-Antwort mit der vCard (öffentliche Seite und Admin nutzen dieselbe Erzeugung). */
export function vcardAntwort(
  k: {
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
  },
  foto: { bytes: Uint8Array; typ: string } | null
): Response {
  const b = BRANDS[k.brand];
  const fotoTyp = foto?.typ === "image/jpeg" ? "JPEG" : foto?.typ === "image/png" ? "PNG" : null;
  const text = baueVCard({
    vorname: k.vorname,
    nachname: k.nachname,
    position: k.position,
    telefon: k.telefon,
    mobil: k.mobil,
    email: k.email,
    kartenUrl: kartenUrl(k.slug),
    website: k.website || b.website,
    links: wirksameLinks(b, k.links),
    brand: b,
    foto: foto && fotoTyp ? { base64: Buffer.from(foto.bytes).toString("base64"), typ: fotoTyp } : null,
  });
  const datei = vcardDateiname(k.vorname, k.nachname);
  return new Response(text, {
    status: 200,
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${datei}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

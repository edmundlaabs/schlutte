/**
 * vCard 3.0 (beste Kompatibilität mit iOS und Android), UTF-8, CRLF, Zeilen nach 75 Bytes gefaltet.
 * Foto als Base64 eingebettet, Firma aus dem Brand, URL der Kontaktseite als Website.
 */
import type { BrandConfig } from "./brands.ts";
import type { KartenLink } from "./links.ts";

export type VCardDaten = {
  vorname: string;
  nachname: string;
  position?: string | null;
  telefon?: string | null;
  mobil?: string | null;
  email?: string | null;
  /** Kontaktseite /k/<slug> */
  kartenUrl: string;
  /** Website der Karte bzw. des Brands */
  website?: string | null;
  links?: KartenLink[];
  brand: BrandConfig;
  foto?: { base64: string; typ: "JPEG" | "PNG" } | null;
};

/** Sonderzeichen nach RFC 2426 maskieren. */
export function vcEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/** Faltet eine Zeile auf max. 75 Bytes (UTF-8), ohne Mehrbyte-Zeichen zu teilen. */
export function falte(zeile: string): string {
  const enc = new TextEncoder();
  const teile: string[] = [];
  let aktuell = "";
  let bytes = 0;
  let grenze = 75;
  for (const zeichen of zeile) {
    const n = enc.encode(zeichen).length;
    if (bytes + n > grenze) {
      teile.push(aktuell);
      aktuell = "";
      bytes = 0;
      grenze = 74; // Folgezeilen beginnen mit einem Leerzeichen
    }
    aktuell += zeichen;
    bytes += n;
  }
  teile.push(aktuell);
  return teile.join("\r\n ");
}

function tel(nummer: string): string {
  return nummer.trim();
}

export function baueVCard(d: VCardDaten): string {
  const b = d.brand;
  const z: string[] = ["BEGIN:VCARD", "VERSION:3.0"];
  z.push(`N;CHARSET=UTF-8:${vcEscape(d.nachname)};${vcEscape(d.vorname)};;;`);
  z.push(`FN;CHARSET=UTF-8:${vcEscape(`${d.vorname} ${d.nachname}`.trim())}`);
  z.push(`ORG;CHARSET=UTF-8:${vcEscape(b.firma)}`);
  if (d.position) z.push(`TITLE;CHARSET=UTF-8:${vcEscape(d.position)}`);
  if (d.telefon) z.push(`TEL;TYPE=WORK,VOICE:${tel(d.telefon)}`);
  if (d.mobil) z.push(`TEL;TYPE=CELL,VOICE:${tel(d.mobil)}`);
  if (d.email) z.push(`EMAIL;TYPE=INTERNET,WORK:${d.email.trim()}`);
  if (b.strasse || b.ort) {
    z.push(
      `ADR;TYPE=WORK;CHARSET=UTF-8:;;${vcEscape(b.strasse ?? "")};${vcEscape(b.ort ?? "")};;${vcEscape(b.plz ?? "")};${vcEscape(b.land ?? "")}`
    );
  }
  z.push(`URL:${d.kartenUrl}`);
  if (d.website && d.website !== d.kartenUrl) z.push(`URL;TYPE=WORK:${d.website}`);
  for (const l of d.links ?? []) z.push(`X-SOCIALPROFILE;TYPE=${l.typ}:${l.url}`);
  if (d.foto) z.push(`PHOTO;ENCODING=b;TYPE=${d.foto.typ}:${d.foto.base64}`);
  z.push("END:VCARD");
  return z.map(falte).join("\r\n") + "\r\n";
}

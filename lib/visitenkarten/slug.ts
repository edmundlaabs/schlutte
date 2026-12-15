/**
 * Adresse einer Karte: intern.grabner.design/k/<slug>, Slug = vorname-nachname-brand.
 * Kleinschreibung, Umlaute umschreiben (ä → ae, ö → oe, ü → ue, ß → ss), Akzente entfernen (é → e),
 * alle anderen Zeichen werden zu „-“. Dubletten bekommen -2, -3 …
 * Der Slug wird nur beim Anlegen erzeugt und danach nie automatisch geändert (gedruckte QR-Codes, NFC-Karten).
 */
import { BRANDS, type BrandKey } from "./brands.ts";

const UMSCHRIFT: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", æ: "ae", ø: "oe", œ: "oe", å: "aa" };

/** Ein Namensteil als Slug-Stück (ohne Bindestriche am Rand). */
export function slugTeil(text: string): string {
  return text
    .toLowerCase()
    .replace(/[äöüßæøœå]/g, (c) => UMSCHRIFT[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Grundform ohne Dubletten-Zähler, z. B. „max-mustermann-grabner-design“. */
export function basisSlug(vorname: string, nachname: string, brandKey: BrandKey): string {
  return [slugTeil(vorname), slugTeil(nachname), BRANDS[brandKey].slugTeil].filter(Boolean).join("-");
}

/** Erster freier Slug: basis, basis-2, basis-3 … */
export function freierSlug(basis: string, vergeben: (slug: string) => boolean): string {
  if (!vergeben(basis)) return basis;
  for (let n = 2; n < 10_000; n++) {
    const kandidat = `${basis}-${n}`;
    if (!vergeben(kandidat)) return kandidat;
  }
  throw new Error("Kein freier Slug gefunden.");
}

/** Gültiges Format (wie der Check in der Datenbank). */
export function istSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 120 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

/** Dateiname der vCard: vorname-nachname.vcf */
export function vcardDateiname(vorname: string, nachname: string): string {
  const teil = [slugTeil(vorname), slugTeil(nachname)].filter(Boolean).join("-");
  return `${teil || "kontakt"}.vcf`;
}

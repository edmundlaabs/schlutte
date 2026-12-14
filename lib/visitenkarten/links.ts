/**
 * Social Links einer Karte (jsonb `links`): [{ typ, label, url }].
 * Nur gepflegte Links erscheinen auf der Kontaktseite und in der vCard.
 */

export type LinkTyp = "instagram" | "linkedin";

export const LINK_TYPEN: readonly { typ: LinkTyp; label: string; beispiel: string }[] = [
  { typ: "instagram", label: "Instagram", beispiel: "https://instagram.com/name" },
  { typ: "linkedin", label: "LinkedIn", beispiel: "https://linkedin.com/in/name" },
];

export type KartenLink = { typ: LinkTyp; label: string; url: string };

/** Eingabe → https-URL, oder null (leer/ungültig). „instagram.com/x“ bekommt https:// davor. */
export function normalisiereUrl(eingabe: unknown): string | null {
  if (typeof eingabe !== "string") return null;
  let s = eingabe.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Gespeicherten jsonb-Wert lesen (unbekannte/kaputte Einträge fallen weg). */
export function leseLinks(value: unknown): KartenLink[] {
  if (!Array.isArray(value)) return [];
  const out: KartenLink[] = [];
  for (const e of value) {
    if (!e || typeof e !== "object") continue;
    const typ = (e as { typ?: unknown }).typ;
    const t = LINK_TYPEN.find((x) => x.typ === typ);
    const url = normalisiereUrl((e as { url?: unknown }).url);
    if (t && url) out.push({ typ: t.typ, label: t.label, url });
  }
  return out;
}

export function linkVon(links: KartenLink[], typ: LinkTyp): KartenLink | undefined {
  return links.find((l) => l.typ === typ);
}

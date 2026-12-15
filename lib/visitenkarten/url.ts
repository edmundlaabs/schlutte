/**
 * Adressen der Karten. QR und NFC zeigen immer auf die feste Produktionsadresse,
 * weil sie gedruckt werden. Herkunft für die Statistik: ?s=qr (QR-Code), ?s=nfc (NFC-Karte), ohne Parameter = link.
 */
import { STANDARD_BASIS_URL } from "../abnahme/public-token.ts";

/**
 * NFC-Karte (eigene Phase): NFC-Adresse (?s=nfc), Zählung und Statistik sind eingeblendet.
 * Das Druck-PDF der Karte folgt, sobald der Entwurf D entschieden ist. false blendet alles NFC-Bezogene aus.
 */
export const NFC_AKTIV = true;

export type Quelle = "qr" | "nfc" | "link";

export const KARTEN_BASIS_URL = STANDARD_BASIS_URL;

export function kartenPfad(slug: string): string {
  return `/k/${encodeURIComponent(slug)}`;
}

export function kartenUrl(slug: string, quelle: Quelle = "link", basis: string = KARTEN_BASIS_URL): string {
  const url = `${basis.replace(/\/+$/, "")}${kartenPfad(slug)}`;
  return quelle === "link" ? url : `${url}?s=${quelle}`;
}

/** Query-Wert → Quelle (alles Unbekannte zählt als link). */
export function quelleAus(value: unknown): Quelle {
  return value === "qr" || value === "nfc" ? value : "link";
}

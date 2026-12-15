/**
 * QR-Code der Karte: URL mit ?s=qr, Fehlerkorrektur M, Ruhezone 4 Module.
 * SVG für den Druck, PNG für den Bildschirm.
 */
import QRCode from "qrcode";
import { kartenUrl } from "./url.ts";

export const QR_OPTIONEN = { errorCorrectionLevel: "M" as const, margin: 4 };

export function qrInhalt(slug: string): string {
  return kartenUrl(slug, "qr");
}

export async function qrSvg(slug: string, farben = { dunkel: "#000000", hell: "#FFFFFF" }): Promise<string> {
  return QRCode.toString(qrInhalt(slug), { ...QR_OPTIONEN, type: "svg", color: { dark: farben.dunkel, light: farben.hell } });
}

export async function qrPng(slug: string, breite = 1024): Promise<Buffer> {
  return QRCode.toBuffer(qrInhalt(slug), { ...QR_OPTIONEN, type: "png", width: breite });
}

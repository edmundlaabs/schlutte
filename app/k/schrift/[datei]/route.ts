import { istHausschrift, ladeHausschrift } from "@/lib/data/visitenkarten-schrift";

/**
 * Hausschrift für die öffentliche Kontaktseite (/k/…) und die Admin-Vorschau.
 * Nur Dateien aus der festen Liste; kein Access-Control-Allow-Origin → Browser laden sie nur auf eigenen Seiten.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ datei: string }> }) {
  const { datei } = await params;
  if (!istHausschrift(datei)) return new Response("Nicht gefunden", { status: 404 });
  const daten = await ladeHausschrift(datei);
  if (!daten) return new Response("Nicht gefunden", { status: 404 });
  return new Response(daten, {
    headers: {
      "Content-Type": "font/woff",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Robots-Tag": "noindex",
    },
  });
}

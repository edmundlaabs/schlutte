import { headers } from "next/headers";
import { ladeKartenFoto, ladeOeffentlicheKarte, zaehle } from "@/lib/data/visitenkarten-public";
import { quelleAus } from "@/lib/visitenkarten/url";
import { vcardAntwort } from "@/lib/visitenkarten/vcard-antwort";
import { erzeugeBremse, istBot } from "@/lib/visitenkarten/zaehlung";

export const dynamic = "force-dynamic";

const bremse = erzeugeBremse(10, 10 * 60 * 1000);

/** vCard einer aktiven Karte; zählt „gespeicherte Kontakte“ (ohne Bots, mit Bremse, ohne Besucherdaten). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const k = await ladeOeffentlicheKarte(slug).catch(() => null);
  if (!k) return new Response("Nicht gefunden", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!k.aktiv) return new Response("Diese Karte ist nicht mehr aktiv.", { status: 410, headers: { "Cache-Control": "no-store" } });

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "?";
  if (!istBot(h.get("user-agent")) && bremse.erlaubt(`${ip}|${slug}`)) {
    await zaehle(k.slug, "vcard_download", quelleAus(new URL(req.url).searchParams.get("s")));
  }
  const foto = k.hatFoto ? await ladeKartenFoto(k.slug).catch(() => null) : null;
  return vcardAntwort(k, foto);
}

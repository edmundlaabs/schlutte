import { headers } from "next/headers";
import { zaehle } from "@/lib/data/visitenkarten-public";
import { istSlug } from "@/lib/visitenkarten/slug";
import { quelleAus } from "@/lib/visitenkarten/url";
import { erzeugeBremse, istBot } from "@/lib/visitenkarten/zaehlung";

export const dynamic = "force-dynamic";

// Höchstens 10 Aufrufe je Gerät-Adresse und Karte in 10 Minuten (nur im Speicher, nichts wird gespeichert).
const bremse = erzeugeBremse(10, 10 * 60 * 1000);

const LEER = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** Aufruf zählen (vom Browser nach dem Laden der Seite). Antwort immer 204, auch wenn nicht gezählt wird. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!istSlug(slug)) return LEER.clone();
  const h = await headers();
  if (istBot(h.get("user-agent"))) return LEER.clone();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "?";
  if (!bremse.erlaubt(`${ip}|${slug}`)) return LEER.clone();

  let quelle = quelleAus(null);
  try {
    const body = (await req.json()) as { t?: unknown; s?: unknown };
    if (body?.t !== "view") return LEER.clone();
    quelle = quelleAus(body.s);
  } catch {
    return LEER.clone();
  }
  await zaehle(slug, "view", quelle);
  return LEER.clone();
}

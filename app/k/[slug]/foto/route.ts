import { ladeKartenFoto } from "@/lib/data/visitenkarten-public";

export const dynamic = "force-dynamic";

/** Foto einer aktiven Karte (Speicherbereich bleibt privat). */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const foto = await ladeKartenFoto(slug).catch(() => null);
  if (!foto) return new Response("Nicht gefunden", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(foto.bytes as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": foto.typ,
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

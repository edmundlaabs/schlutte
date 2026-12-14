import { requireAdmin } from "@/lib/auth/admin-guard";
import { ladeKarte } from "@/lib/data/visitenkarten";
import { qrPng, qrSvg } from "@/lib/visitenkarten/qr";

export const dynamic = "force-dynamic";

/** QR-Code der Karte (…?s=qr): ?format=svg für den Druck, ?format=png (1024 px) für den Bildschirm. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Keine Berechtigung", { status: 403 });
  }
  const { id } = await params;
  const r = await ladeKarte(id).catch(() => null);
  if (!r) return new Response("Nicht gefunden", { status: 404 });
  const format = new URL(req.url).searchParams.get("format") === "png" ? "png" : "svg";
  const name = `qr-${r.karte.slug}.${format}`;
  const kopf = { "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" };
  if (format === "png") {
    const png = await qrPng(r.karte.slug);
    return new Response(new Uint8Array(png), { headers: { ...kopf, "Content-Type": "image/png" } });
  }
  return new Response(await qrSvg(r.karte.slug), { headers: { ...kopf, "Content-Type": "image/svg+xml; charset=utf-8" } });
}

import { requireAdmin } from "@/lib/auth/admin-guard";
import { ladeFotoAdmin, ladeKarte } from "@/lib/data/visitenkarten";
import { bildTyp } from "@/lib/data/visitenkarten-public";
import { wallpaperBild } from "@/lib/visitenkarten/wallpaper-bild";
import { wallpaperDateiname } from "@/lib/visitenkarten/wallpaper-layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * QR-Wallpaper BF2 (PNG 1290 × 2796) – nur Admin.
 * ?hell=1   Variante mit hellem Schleier (Scanner-Test für dunkle Brands)
 * ?inline=1 für die Vorschau im Admin statt Download
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Keine Berechtigung", { status: 403 });
  }
  const { id } = await params;
  const r = await ladeKarte(id).catch(() => null);
  if (!r) return new Response("Nicht gefunden", { status: 404 });
  const q = new URL(req.url).searchParams;
  const hell = q.get("hell") === "1";

  let hintergrund: { bytes: Uint8Array; typ: string } | null = null;
  if (r.karte.wallpaperPfad) {
    const bytes = await ladeFotoAdmin(r.karte.wallpaperPfad);
    const typ = bytes ? bildTyp(bytes) : null;
    // Satori liest JPEG und PNG; WebP wird beim Hochladen bereits in JPEG umgewandelt.
    if (bytes && (typ === "image/jpeg" || typ === "image/png")) hintergrund = { bytes, typ };
  }

  const datei = wallpaperDateiname(r.karte.slug, hell);
  try {
    return await wallpaperBild(
      {
        brand: r.karte.brand,
        slug: r.karte.slug,
        vorname: r.inhaber.vorname,
        nachname: r.inhaber.nachname,
        position: r.karte.position,
        hintergrund,
      },
      {
        hell,
        headers: {
          "Content-Disposition": `${q.get("inline") === "1" ? "inline" : "attachment"}; filename="${datei}"`,
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (e) {
    console.error("[visitenkarten] Wallpaper fehlgeschlagen", e);
    return new Response("Wallpaper konnte nicht erzeugt werden.", { status: 500 });
  }
}

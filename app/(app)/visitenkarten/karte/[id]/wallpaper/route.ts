import { requireAdmin } from "@/lib/auth/admin-guard";
import { ladeKarte } from "@/lib/data/visitenkarten";
import { wallpaperHintergrund } from "@/lib/data/visitenkarten-wallpaper";
import { createClient } from "@/lib/supabase/server";
import { isGeraet } from "@/lib/visitenkarten/finishes";
import { wallpaperBild } from "@/lib/visitenkarten/wallpaper-bild";
import { wallpaperDateiname } from "@/lib/visitenkarten/wallpaper-layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * QR-Wallpaper B2.3 (PNG) – nur Admin.
 * ?geraet=iphone (1290 × 2796, Standard) | android (1440 × 3200)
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
  const g = q.get("geraet");
  const geraet = isGeraet(g) ? g : "iphone";

  const datei = wallpaperDateiname(r.karte.slug, geraet);
  try {
    const hintergrund = await wallpaperHintergrund(await createClient(), {
      brand: r.karte.brand,
      finish: r.karte.wallpaperFinish,
      hintergrundId: r.karte.wallpaperHintergrundId,
    });
    return await wallpaperBild(
      {
        brand: r.karte.brand,
        slug: r.karte.slug,
        vorname: r.inhaber.vorname,
        nachname: r.inhaber.nachname,
        position: r.karte.position,
        hintergrund,
        geraet,
      },
      {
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

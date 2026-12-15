import { getCurrentUserContext } from "@/lib/auth/roles";
import { ladeEigeneKarteFuerWallpaper } from "@/lib/data/visitenkarten-eigene";
import { wallpaperHintergrund } from "@/lib/data/visitenkarten-wallpaper";
import { createAdminClient } from "@/lib/supabase/admin";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { isGeraet } from "@/lib/visitenkarten/finishes";
import { wallpaperBild } from "@/lib/visitenkarten/wallpaper-bild";
import { wallpaperDateiname } from "@/lib/visitenkarten/wallpaper-layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Eigenes QR-Wallpaper (Button „Visitenkarte“): nur die eigene aktive Karte des angemeldeten Mitarbeiters.
 * ?geraet=iphone (Standard) | android
 */
export async function GET(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx?.employee?.id) return new Response("Keine Berechtigung", { status: 403 });
  const { brand } = await params;
  if (!isBrandKey(brand)) return new Response("Nicht gefunden", { status: 404 });
  const k = await ladeEigeneKarteFuerWallpaper(ctx.employee.id, brand).catch(() => null);
  if (!k) return new Response("Nicht gefunden", { status: 404 });
  const g = new URL(req.url).searchParams.get("geraet");
  const geraet = isGeraet(g) ? g : "iphone";
  try {
    const hintergrund = await wallpaperHintergrund(createAdminClient(), { brand, finish: k.finish, hintergrundId: k.hintergrundId });
    return await wallpaperBild(
      { brand, slug: k.slug, vorname: k.vorname, nachname: k.nachname, position: k.position, hintergrund, geraet },
      {
        headers: {
          "Content-Disposition": `attachment; filename="${wallpaperDateiname(k.slug, geraet)}"`,
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (e) {
    console.error("[visitenkarten] Eigenes Wallpaper fehlgeschlagen", e);
    return new Response("Wallpaper konnte nicht erzeugt werden.", { status: 500 });
  }
}

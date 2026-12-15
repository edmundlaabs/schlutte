import { getCurrentUserContext } from "@/lib/auth/roles";
import { bildTyp } from "@/lib/data/visitenkarten-public";
import { ladeEigeneKarteFuerWallpaper } from "@/lib/data/visitenkarten-eigene";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { wallpaperBild } from "@/lib/visitenkarten/wallpaper-bild";
import { wallpaperDateiname } from "@/lib/visitenkarten/wallpaper-layout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Eigenes QR-Wallpaper (Button „Visitenkarte“): nur die eigene aktive Karte des angemeldeten Mitarbeiters. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx?.employee?.id) return new Response("Keine Berechtigung", { status: 403 });
  const { brand } = await params;
  if (!isBrandKey(brand)) return new Response("Nicht gefunden", { status: 404 });
  const k = await ladeEigeneKarteFuerWallpaper(ctx.employee.id, brand).catch(() => null);
  if (!k) return new Response("Nicht gefunden", { status: 404 });
  const typ = k.hintergrund ? bildTyp(k.hintergrund) : null;
  const hintergrund = k.hintergrund && (typ === "image/jpeg" || typ === "image/png") ? { bytes: k.hintergrund, typ } : null;
  try {
    return await wallpaperBild(
      { brand, slug: k.slug, vorname: k.vorname, nachname: k.nachname, position: k.position, hintergrund },
      {
        headers: {
          "Content-Disposition": `attachment; filename="${wallpaperDateiname(k.slug)}"`,
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (e) {
    console.error("[visitenkarten] Eigenes Wallpaper fehlgeschlagen", e);
    return new Response("Wallpaper konnte nicht erzeugt werden.", { status: 500 });
  }
}

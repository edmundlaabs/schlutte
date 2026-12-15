import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BrandKey } from "@/lib/visitenkarten/brands";
import type { FinishKey } from "@/lib/visitenkarten/finishes";
import type { WallpaperHintergrund } from "@/lib/visitenkarten/wallpaper-bild";

/**
 * Hintergrund des Wallpapers einer Karte bestimmen:
 * gewähltes Bibliotheksbild → sonst höllental-Finish → sonst Grundfarbe des Brands.
 * Der Client entscheidet über die Rechte (Admin: Sitzung, eigenes Wallpaper: Service-Role).
 */
export async function wallpaperHintergrund(
  client: SupabaseClient,
  karte: { brand: BrandKey; finish: FinishKey; hintergrundId: string | null }
): Promise<WallpaperHintergrund> {
  if (karte.hintergrundId) {
    const { data } = await client.from("visitenkarten_hintergruende").select("pfad").eq("id", karte.hintergrundId).maybeSingle();
    const pfad = (data as { pfad: string } | null)?.pfad;
    if (pfad) {
      const dl = await client.storage.from("visitenkarten").download(pfad);
      if (!dl.error && dl.data) return { art: "bild", bytes: new Uint8Array(await dl.data.arrayBuffer()) };
    }
    console.error("[visitenkarten] Bibliotheksbild nicht ladbar, nehme Finish/Brand", karte.hintergrundId);
  }
  return karte.brand === "hoellental" ? { art: "finish", finish: karte.finish } : { art: "brand" };
}

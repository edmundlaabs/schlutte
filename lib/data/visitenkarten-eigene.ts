import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND_KEYS, isBrandKey, type BrandKey } from "@/lib/visitenkarten/brands";
import { STANDARD_FINISH, isFinishKey } from "@/lib/visitenkarten/finishes";
import { qrSvg } from "@/lib/visitenkarten/qr";

/**
 * Eigene Visitenkarten des angemeldeten Mitarbeiters (Button „Visitenkarte“ im Kopfbereich).
 * Mitarbeiter haben per RLS keinen Lesezugriff auf die Tabellen; deshalb liest der Server gezielt
 * mit der Service-Role – nur aktive Karten, nur über die eigene employee_id, nur die Anzeige-Felder.
 */

export type EigeneKarte = {
  brand: BrandKey;
  slug: string;
  vorname: string;
  nachname: string;
  position: string | null;
  /** QR-Code (…?s=qr) als SVG, schwarz auf weiß */
  qr: string;
};

type Zeile = { brand: string; slug: string; position: string | null; holder_id: string };

async function ladeRoh(employeeId: string) {
  const admin = createAdminClient();
  const { data: inhaber } = await admin
    .from("visitenkarten_inhaber")
    .select("id, first_name, last_name")
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (!inhaber) return null;
  const { data: karten } = await admin
    .from("visitenkarten")
    .select("brand, slug, position, holder_id")
    .eq("holder_id", inhaber.id)
    .eq("is_active", true);
  return { inhaber: inhaber as { id: string; first_name: string; last_name: string }, karten: (karten ?? []) as Zeile[] };
}

/** Für den Kopfbereich. Fehler werden verschluckt: der Button darf die Seite nie stören. */
export async function ladeEigeneKarten(employeeId: string | null | undefined): Promise<EigeneKarte[]> {
  if (!employeeId) return [];
  try {
    const roh = await ladeRoh(employeeId);
    if (!roh) return [];
    const karten = roh.karten
      .filter((k) => isBrandKey(k.brand))
      .sort((a, b) => BRAND_KEYS.indexOf(a.brand as BrandKey) - BRAND_KEYS.indexOf(b.brand as BrandKey));
    return await Promise.all(
      karten.map(async (k) => ({
        brand: k.brand as BrandKey,
        slug: k.slug,
        vorname: roh.inhaber.first_name,
        nachname: roh.inhaber.last_name,
        position: k.position,
        qr: await qrSvg(k.slug),
      }))
    );
  } catch (e) {
    console.error("[visitenkarten] Eigene Karten nicht geladen", e);
    return [];
  }
}

/** Eigene aktive Karte eines Brands mit Wallpaper-Einstellungen (für das eigene Wallpaper). */
export async function ladeEigeneKarteFuerWallpaper(employeeId: string, brand: BrandKey) {
  const admin = createAdminClient();
  const roh = await ladeRoh(employeeId);
  if (!roh) return null;
  const k = roh.karten.find((x) => x.brand === brand);
  if (!k) return null;
  const { data } = await admin.from("visitenkarten").select("wallpaper_finish, wallpaper_hintergrund_id").eq("slug", k.slug).maybeSingle();
  const w = data as { wallpaper_finish: string; wallpaper_hintergrund_id: string | null } | null;
  const finish = w?.wallpaper_finish;
  return {
    slug: k.slug,
    position: k.position,
    vorname: roh.inhaber.first_name,
    nachname: roh.inhaber.last_name,
    finish: isFinishKey(finish) ? finish : STANDARD_FINISH,
    hintergrundId: w?.wallpaper_hintergrund_id ?? null,
  };
}

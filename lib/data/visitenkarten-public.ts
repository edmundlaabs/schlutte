import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { istSlug } from "@/lib/visitenkarten/slug";
import { leseOeffentlicheKarte, type OeffentlicheKarte } from "@/lib/visitenkarten/oeffentlich";
import type { EventTyp } from "@/lib/visitenkarten/zaehlung";
import type { Quelle } from "@/lib/visitenkarten/url";

/**
 * Öffentliche Karte über die Funktion visitenkarte_public (anon-Key, ohne Sitzung, ohne Cookies).
 * Die Tabellen selbst sind für anon gesperrt; die Funktion liefert nur freigegebene Felder aktiver Karten.
 */
export async function ladeOeffentlicheKarte(slug: string): Promise<OeffentlicheKarte | null> {
  if (!istSlug(slug)) return null;
  const anon = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await anon.rpc("visitenkarte_public", { p_slug: slug });
  if (error) throw new Error(error.message);
  return leseOeffentlicheKarte(data);
}

/** Foto einer aktiven Karte aus dem privaten Speicherbereich (Service-Role, nur serverseitig). */
export async function ladeKartenFoto(slug: string): Promise<{ bytes: Uint8Array; typ: string } | null> {
  if (!istSlug(slug)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("visitenkarten").select("photo_path").eq("slug", slug).eq("is_active", true).maybeSingle();
  const pfad = data?.photo_path as string | null | undefined;
  if (!pfad) return null;
  const dl = await admin.storage.from("visitenkarten").download(pfad);
  if (dl.error || !dl.data) return null;
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  return { bytes, typ: bildTyp(bytes) ?? (dl.data.type || "application/octet-stream") };
}

/** MIME-Typ aus den ersten Bytes (JPEG, PNG, WebP). */
export function bildTyp(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return null;
}

/** Zählt ein Ereignis (nur aktive Karten; Bremse in der Datenbank). Fehler werden verschluckt – Zählen darf nie stören. */
export async function zaehle(slug: string, typ: EventTyp, quelle: Quelle): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.rpc("visitenkarte_event", { p_slug: slug, p_type: typ, p_source: quelle });
  } catch (e) {
    console.error("Visitenkarten-Zählung fehlgeschlagen:", e);
  }
}

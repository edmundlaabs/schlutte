import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { nachtragslisteDateiname } from "@/lib/abnahme/filename";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BYTES = 15 * 1024 * 1024;

/** Legt die im Browser erzeugte Nachtragsliste (PDF) ab: multipart mit `id` (Protokoll) und `datei`. Fester Pfad je Protokoll. */
export async function POST(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const datei = form?.get("datei");
  if (!UUID.test(id) || !(datei instanceof Blob)) return jsonFehler(400, "Ungültige Anfrage.");
  if (datei.size === 0 || datei.size > MAX_BYTES) return jsonFehler(400, "Die Datei ist leer oder zu groß.");
  const bytes = new Uint8Array(await datei.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return jsonFehler(400, "Das ist kein PDF.");

  const supabase = await createClient();
  const p = await supabase.from("abnahme_protokolle").select("id").eq("id", id).maybeSingle();
  if (p.error || !p.data) return jsonFehler(404, "Protokoll nicht gefunden.");

  const pfad = `protokoll/${id}/nachtragsliste.pdf`;
  const up = await createAdminClient().storage.from("abnahme").upload(pfad, bytes, { contentType: "application/pdf", upsert: true });
  if (up.error) return jsonFehler(500, up.error.message);
  const r = await supabase.from("abnahme_nachtragslisten").upsert({ protokoll_id: id, pdf_path: pfad, erzeugt_at: new Date().toISOString(), erzeugt_von: ctx.employee?.id ?? null }, { onConflict: "protokoll_id" });
  if (r.error) return jsonFehler(500, r.error.message);
  return Response.json({ ok: true });
}

/** Download der abgelegten Nachtragsliste: ?id=<Protokoll>[&inline=1] */
export async function GET(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const u = new URL(request.url);
  const id = u.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return jsonFehler(400, "Ungültige Anfrage.");
  const supabase = await createClient();
  const [l, p] = await Promise.all([
    supabase.from("abnahme_nachtragslisten").select("pdf_path,erzeugt_at").eq("protokoll_id", id).maybeSingle(),
    supabase.from("abnahme_protokolle").select("kommission_nr,kunde").eq("id", id).maybeSingle(),
  ]);
  if (!l.data || !p.data) return jsonFehler(404, "Keine Nachtragsliste vorhanden.");
  const dl = await supabase.storage.from("abnahme").download(l.data.pdf_path as string);
  if (dl.error || !dl.data) return jsonFehler(404, "PDF konnte nicht gelesen werden.");
  const name = nachtragslisteDateiname(p.data.kommission_nr as string | null, p.data.kunde as string, String(l.data.erzeugt_at).slice(0, 10));
  return new Response(dl.data, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${u.searchParams.get("inline") ? "inline" : "attachment"}; filename="${name}"` } });
}

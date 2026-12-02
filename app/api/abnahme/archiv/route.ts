import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { bauePlan, MAX_ZIP_BYTES, paketName } from "@/lib/abnahme/archiv";
import { ladeArchivQuelle } from "@/lib/data/abnahme-archiv";

export const dynamic = "force-dynamic";

/** Paketliste für den ZIP-Download: ?nr=<Kommission> oder ?id=<Protokoll>. Liefert kurzlebige Download-Links, schreibt nichts. */
export async function GET(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const u = new URL(request.url);
  const supabase = await createClient();
  const q = await ladeArchivQuelle(supabase, { nr: u.searchParams.get("nr"), id: u.searchParams.get("id") }).catch(() => null);
  if (!q) return jsonFehler(404, "Keine Dokumente gefunden.");
  const name = paketName(q.ordnerNr, q.kunde);
  const plan = bauePlan(name, q.dokumente, q.objekte);
  const bytes = plan.reduce((n, d) => n + d.size, 0);
  if (plan.length === 0) return jsonFehler(404, "Keine Dateien vorhanden.");
  if (bytes > MAX_ZIP_BYTES) return jsonFehler(413, "Das Paket ist größer als 1 GB und lässt sich nicht im Browser packen. Bitte das Büro informieren.");
  const signed = await supabase.storage.from("abnahme").createSignedUrls(plan.map((d) => d.storage), 3600);
  if (signed.error) return jsonFehler(500, signed.error.message);
  const url = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return Response.json({
    ok: true,
    name,
    bytes,
    protokollIds: q.dokumente.map((d) => d.id),
    dateien: plan.map((d) => ({ zip: d.zip, size: d.size, url: url.get(d.storage) ?? null })),
  });
}

/** Protokolliert einen vollständigen ZIP-Download (wer, wann, wie viele Dateien). Wird vom Browser nach dem Download gesendet. */
export async function POST(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const b = (await request.json().catch(() => null)) as { nr?: string | null; id?: string | null; dateien?: number; bytes?: number } | null;
  if (!b) return jsonFehler(400, "Ungültige Anfrage.");
  const supabase = await createClient();
  const q = await ladeArchivQuelle(supabase, { nr: b.nr, id: b.id }).catch(() => null);
  if (!q) return jsonFehler(404, "Keine Dokumente gefunden.");
  const plan = bauePlan("x", q.dokumente, q.objekte);
  // Nur ein vollständiges Paket gilt als archiviert: Dateianzahl muss zur Liste passen.
  if (!Number.isFinite(b.dateien) || b.dateien !== plan.length) return jsonFehler(409, "Das Paket war nicht vollständig. Bitte erneut herunterladen.");
  const ins = await createAdminClient().from("abnahme_archiv_log").insert({
    kommission_nr: q.ordnerNr, protokoll_ids: q.dokumente.map((d) => d.id), aktion: "zip", nutzer_id: ctx.userId,
    nutzer_name: ctx.employee?.name ?? ctx.email ?? "unbekannt", dateien: plan.length, bytes: Math.max(0, Math.round(Number(b.bytes) || 0)),
  });
  if (ins.error) return jsonFehler(500, ins.error.message);
  return Response.json({ ok: true });
}

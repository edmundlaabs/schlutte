import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { archivStatus } from "@/lib/abnahme/archiv";
import { ladeArchivQuelle, originaleVon } from "@/lib/data/abnahme-archiv";

export const dynamic = "force-dynamic";

/**
 * Löscht die Originalbilder (*.orig.jpg) einer Kommission – nur nach protokolliertem ZIP-Download, nur bei abgeschlossenen
 * Abnahmen, nur für Büro/Admin. Die 1600-px-Fotos, Vorschauen, PDFs und der Online-Link des Kunden bleiben unverändert;
 * `path_original` wird auf NULL gesetzt, damit der Online-Link auf das 1600-px-Foto zurückfällt (lib/abnahme/foto-pfade.ts).
 */
export async function POST(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  if (!ctx.isFinance) return jsonFehler(403, "Nur Büro/Admin darf Originalbilder löschen.");
  const b = (await request.json().catch(() => null)) as { nr?: string | null; id?: string | null; bestaetigt?: boolean } | null;
  if (!b?.bestaetigt) return jsonFehler(400, "Bestätigung fehlt.");
  const supabase = await createClient();
  const q = await ladeArchivQuelle(supabase, { nr: b.nr, id: b.id }).catch(() => null);
  if (!q) return jsonFehler(404, "Keine Dokumente gefunden.");
  const ids = q.dokumente.map((d) => d.id);
  const admin = createAdminClient();
  const logs = await admin.from("abnahme_archiv_log").select("aktion,nutzer_name,created_at,dateien,bytes").overlaps("protokoll_ids", ids);
  if (logs.error) return jsonFehler(500, logs.error.message);
  const orig = originaleVon(q);
  const st = archivStatus(q.dokumente, (logs.data ?? []) as Parameters<typeof archivStatus>[1], orig.length);
  if (!st.kannLoeschen) return jsonFehler(409, st.grund);

  // Zuerst die Pfade zurücksetzen (der Online-Link fällt auf das 1600-px-Foto zurück), dann die Dateien löschen. (Service-Role; die Sperr-Trigger gelten nur für Nutzer-Sitzungen). Nur path_original ändert sich.
  for (const tabelle of ["abnahme_fotos", "abnahme_objektfotos", "abnahme_kundenwunsch_fotos"]) {
    const u = await admin.from(tabelle).update({ path_original: null }).in("protokoll_id", ids).not("path_original", "is", null);
    // 1.13.0: Nachtragsfotos; vor der Migration fehlt die Tabelle (dann gibt es dort auch keine Originale).
    if (u.error && tabelle === "abnahme_kundenwunsch_fotos" && /schema cache|does not exist/i.test(u.error.message)) continue;
    if (u.error) return jsonFehler(500, `Pfade nicht zurückgesetzt: ${u.error.message}`);
  }
  const namen = orig.map((o) => o.name);
  for (let i = 0; i < namen.length; i += 100) {
    const r = await admin.storage.from("abnahme").remove(namen.slice(i, i + 100));
    if (r.error) return jsonFehler(500, `Löschen abgebrochen: ${r.error.message}`);
  }
  const bytes = orig.reduce((n, o) => n + o.size, 0);
  await admin.from("abnahme_archiv_log").insert({
    kommission_nr: q.ordnerNr, protokoll_ids: ids, aktion: "originale_geloescht", nutzer_id: ctx.userId,
    nutzer_name: ctx.employee?.name ?? ctx.email ?? "unbekannt", dateien: namen.length, bytes,
  });
  return Response.json({ ok: true, geloescht: namen.length, bytes });
}

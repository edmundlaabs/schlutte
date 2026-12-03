import { createClient } from "@/lib/supabase/server";
import { getActiveEmployees } from "@/lib/data/employees";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { rowsToDoc, rowToVorlage } from "@/lib/abnahme/mapping";
import { wunschFotoPfade } from "@/lib/abnahme/kundenwunsch";
import { haeufigePruefpunkte } from "@/lib/data/abnahme-pruefpunkte";

export const dynamic = "force-dynamic";

/**
 * „Für Baustelle laden“: liefert alle Daten
 * (inkl. Vorlagen, Mitarbeiterliste, angemeldeter Nutzer, signierte URLs vorhandener Bilder).
 */
export async function POST(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const body = (await request.json().catch(() => null)) as { typ?: string; id?: string; deviceId?: string } | null;
  if (!body?.id || !body.deviceId || (body.typ !== "abnahme" && body.typ !== "regie")) return jsonFehler(400, "Ungültige Anfrage.");

  const supabase = await createClient();
  // Kein Auschecken: mehrere Geräte dürfen laden und bearbeiten, der Sync gleicht bei Abweichungen ab.

  const me = { id: ctx.employee?.id ?? null, name: ctx.employee?.name ?? ctx.email ?? "" };
  const employees = (await getActiveEmployees())
    .filter((e) => e.id && e.is_active !== false)
    // E-Mail seit 1.12.0 für die Empfängerliste im Abschluss (technische Login-Adressen zählen nicht).
    .map((e) => ({ id: e.id as string, name: e.name, email: e.email && !isSyntheticLoginEmail(e.email) ? e.email : null }));
  const vorlagenRes = await supabase.from("abnahme_vorlagen").select("*").order("sort");
  const vorlagen = (vorlagenRes.data ?? []).map(rowToVorlage);
  // Prüfpunkt-Vorschläge für offline (ein Fehler hier verhindert das Laden nicht).
  const pruefpunkteHaeufig = await haeufigePruefpunkte(supabase).catch(() => null);

  if (body.typ === "regie") {
    const reg = await supabase.from("abnahme_regieberichte").select("*").eq("id", body.id).single();
    if (reg.error) return jsonFehler(404, reg.error.message);
    const zeilen = await supabase.from("abnahme_regie_zeilen").select("*").eq("regiebericht_id", body.id).order("pos");
    return Response.json({ ok: true, typ: "regie", row: reg.data, zeilen: zeilen.data ?? [], vorlagen, employees, me, signed: {} });
  }

  const id = body.id;
  const [p, ra, po, pr, ma, fo, of, un, kw, kwf, nt] = await Promise.all([
    supabase.from("abnahme_protokolle").select("*").eq("id", id).single(),
    supabase.from("abnahme_raeume").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_positionen").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_pruefpunkte").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_maengel").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_fotos").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_objektfotos").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_unterschriften").select("*").eq("protokoll_id", id),
    supabase.from("abnahme_kundenwuensche").select("*").eq("protokoll_id", id),
    // Seit 1.13.0 (vor der Migration: Fehler → ohne weitere Fotos und ohne Nummern-Grundlage).
    supabase.from("abnahme_kundenwunsch_fotos").select("*").eq("protokoll_id", id),
    supabase.rpc("abnahme_nt_hoechste", { p_protokoll: id }),
  ]);
  if (p.error) return jsonFehler(404, p.error.message);
  const doc = rowsToDoc({
    protokoll: p.data, raeume: ra.data ?? [], positionen: po.data ?? [], pruefpunkte: pr.data ?? [],
    maengel: ma.data ?? [], fotos: fo.data ?? [], objektfotos: of.data ?? [], unterschriften: un.data ?? [], kundenwuensche: kw.data ?? [],
    ...(kwf.error ? {} : { kundenwunschFotos: kwf.data ?? [] }),
  });
  // Grundlage für vorläufige NT-Nummern offline (höchste vergebene Nummer der Kommission bzw. Protokoll-Kette).
  if (!nt.error && typeof nt.data === "number") doc.ntHoechste = nt.data;
  if (doc.status === "abgeschlossen") return jsonFehler(409, "Das Protokoll ist bereits abgeschlossen.");

  // Bereits hochgeladene Bilder (z. B. bei Gerätewechsel) für die Offline-Nutzung bereitstellen.
  const paths = [...doc.fotos.map((f) => f.path), ...(doc.objektFotos ?? []).map((f) => f.path), ...wunschFotoPfade(doc), ...doc.unterschriften.map((u) => u.bildPath)].filter((x): x is string => Boolean(x));
  const signed: Record<string, string> = {};
  if (paths.length) {
    const res = await supabase.storage.from("abnahme").createSignedUrls(paths, 3600);
    for (const e of res.data ?? []) if (e.path && e.signedUrl) signed[e.path] = e.signedUrl;
  }
  if (doc.status === "bereit") doc.status = "in_arbeit";
  return Response.json({ ok: true, typ: "abnahme", doc, vorlagen, employees, me, signed, pruefpunkteHaeufig });
}

import { pfadWarnungen } from "@/lib/abnahme/pfade";
import { createClient } from "@/lib/supabase/server";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { docToRows } from "@/lib/abnahme/mapping";
import type { ProtokollDoc } from "@/lib/abnahme/types";
import { syncRegie } from "@/lib/abnahme/regie-sync";
import { ladeProtokollDoc } from "@/lib/data/abnahme";
import type { RegieStandArchiv, StandArchiv } from "@/lib/abnahme/staende";
import { istPublicToken } from "@/lib/abnahme/public-token";
import { erzeugeBehebungsListe } from "@/lib/data/abnahme-behebung";
import { ntEintraege, wunschFotoPfade } from "@/lib/abnahme/kundenwunsch";
import { mitarbeiterFuerSync } from "@/lib/abnahme/zuweisung";

export const dynamic = "force-dynamic";

type Body = { typ?: string; deviceId?: string; baseRev?: number; doc?: ProtokollDoc; regie?: unknown; archiv?: StandArchiv | RegieStandArchiv };

/**
 * Sync eines Dokuments vom Tablet. Reihenfolge: Protokollzeile (nie direkt „abgeschlossen“) →
 * Kinder → bei Abschluss zuletzt der Statuswechsel (sonst sperrt der Trigger die Kinder).
 * Voraussetzungen: Gerät hält den Checkout, rev stimmt, Dokument serverseitig noch nicht abgeschlossen.
 */
export async function POST(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body?.deviceId) return jsonFehler(400, "Ungültige Anfrage.");
  const supabase = await createClient();

  if (body.typ === "regie") return syncRegie(supabase, ctx, body as never);
  const doc = body.doc;
  if (body.typ !== "abnahme" || !doc?.id) return jsonFehler(400, "Ungültige Anfrage.");

  // Die Kommissionsnummer darf leer sein (Protokoll ohne Kommission); der Kunde ist immer Pflicht.
  if (!doc.kunde?.trim()) return jsonFehler(422, "Der Kundenname ist Pflicht.");

  // Öffentlicher Link: Format prüfen und Eindeutigkeit sichern (Token entsteht auf dem Gerät).
  if (doc.publicToken != null) {
    if (!istPublicToken(doc.publicToken)) return jsonFehler(422, "Ungültiges Token-Format.");
    const dup = await supabase.from("abnahme_protokolle").select("id").eq("public_token", doc.publicToken).neq("id", doc.id).limit(1);
    if (dup.error) return jsonFehler(500, dup.error.message);
    if (dup.data?.length) return jsonFehler(409, "Der Online-Link ist bereits vergeben. Bitte im Büro „Neuen Link erzeugen“.");
  }

  const cur = await supabase
    .from("abnahme_protokolle")
    .select("id,status,rev,mitarbeiter_id,mitarbeiter_name")
    .eq("id", doc.id)
    .maybeSingle();
  if (cur.error) return jsonFehler(500, cur.error.message);
  const existiert = Boolean(cur.data);
  // Protokolle entstehen immer online (Import/manuell): fehlt die Zeile, wurde das Protokoll gelöscht – nicht neu anlegen.
  if (!existiert) return jsonFehler(410, "Dieses Protokoll wurde auf dem Server gelöscht. Lokale Kopie bitte verwerfen.");
  if (cur.data!.status === "abgeschlossen") return jsonFehler(409, "Das Protokoll ist serverseitig bereits abgeschlossen.");
  // Kein Auschecken: Hat sich der Server-Stand seit dem letzten Abgleich verändert (anderes Gerät, Büro), wird nichts
  // überschrieben, sondern der Server-Stand zurückgegeben – das Gerät gleicht ihn mit dem Nutzer ab.
  // 1.17.0: Ohne baseRev (sehr alter Gerätestand) gilt das ebenfalls als Abweichung – sonst überschriebe eine alte
  // Kopie ungeprüft alles, auch eine Zuweisung aus dem Büro.
  if (typeof body.baseRev !== "number" || cur.data!.rev !== body.baseRev) {
    const serverDoc = await ladeProtokollDoc(doc.id);
    if (!serverDoc) return jsonFehler(500, "Server-Stand konnte nicht gelesen werden.");
    const paths = [...serverDoc.fotos.map((f) => f.path), ...(serverDoc.objektFotos ?? []).map((f) => f.path), ...wunschFotoPfade(serverDoc), ...serverDoc.unterschriften.map((u) => u.bildPath)].filter((x): x is string => Boolean(x));
    const signed: Record<string, string> = {};
    if (paths.length) {
      const res = await supabase.storage.from("abnahme").createSignedUrls(paths, 3600);
      for (const e of res.data ?? []) if (e.path && e.signedUrl) signed[e.path] = e.signedUrl;
    }
    return Response.json({ ok: false, konflikt: true, error: "Das Protokoll wurde zwischenzeitlich geändert (Abgleich nötig).", serverDoc, signed }, { status: 409 });
  }
  // Nach einem Abgleich: beide Stände archivieren (Tablet-Stand vor dem Abgleich, Server-Stand vor dem Abgleich).
  if (body.archiv?.tablet && body.archiv?.server) {
    const jetzt = new Date().toISOString();
    const a = await supabase.from("abnahme_staende").insert([
      { protokoll_id: doc.id, art: "tablet", rev: body.baseRev ?? 0, geraet: body.deviceId, erstellt_von: ctx.employee?.id ?? null, doc: body.archiv.tablet, created_at: jetzt },
      { protokoll_id: doc.id, art: "server", rev: cur.data!.rev, geraet: body.deviceId, erstellt_von: ctx.employee?.id ?? null, doc: body.archiv.server, created_at: jetzt },
    ]);
    if (a.error) return jsonFehler(500, `Archiv: ${a.error.message}`);
  }
  const nextRev = (cur.data?.rev ?? 0) + 1;
  const abschluss = doc.status === "abgeschlossen";
  // 1.17.0: Fehlt der Mitarbeiter im Gerätestand, bleibt der auf dem Server (Zuweisung); erst ohne beide der Anmeldende.
  const rows = docToRows({ ...doc, ...mitarbeiterFuerSync(doc, cur.data as { mitarbeiter_id?: string | null; mitarbeiter_name?: string | null }, ctx.employee?.id ?? null) });
  // Die Herkunft legt allein der Server fest (beim Anlegen): ein älteres Tablet-Dokument ohne „quelle“
  // würde sonst „manuell“/„vorlage“ auf „profacto“ zurücksetzen.
  delete (rows.protokoll as Record<string, unknown>).quelle;
  // 1.9.0: Verknüpfung zur ursprünglichen Abnahme legt der Server beim Anlegen fest; ein älterer Gerätestand kennt sie nicht.
  delete (rows.protokoll as Record<string, unknown>).folge_von;
  // Ein Gerätestand von vor 1.9.0 kennt keine Kundenwünsche: dann weder schreiben noch (auf dem Server) löschen.
  const mitWuenschen = doc.kundenwuensche !== undefined;

  const fail = (what: string, message: string) => jsonFehler(500, `${what}: ${message}`);

  // Foto-Varianten nie durch einen älteren Gerätestand wegschreiben: ein auf dem Server vorhandener Pfad bleibt,
  // wenn das Gerät (noch) keinen kennt (Originale laufen über /api/abnahme/original).
  // 1.13.0: NT-Nummern vergibt allein der Server (Sperre je Kommission). Vorläufige Nummern des Geräts bleiben, wenn frei;
  // beim Abschluss-Sync bleibt die Nummer des Geräts immer (das PDF ist schon unterschrieben).
  const ntNummern: Record<string, number> = {};
  let ntHoechste: number | undefined;
  let ntKonflikte = 0;
  if (mitWuenschen && (rows.kundenwuensche ?? []).length) {
    const eintraege = ntEintraege(doc);
    const v = await supabase.rpc("abnahme_nt_vergeben", { p_protokoll: doc.id, p_eintraege: eintraege.map((e) => ({ ursprung: e.ursprung, nr: e.nr })), p_erzwingen: abschluss });
    if (v.error) {
      // Vor der Migration gibt es weder Funktion noch Spalten: ohne Nummern weiter (wie bisher).
      if (!/abnahme_nt_vergeben|function|schema cache/i.test(v.error.message)) return fail("Nachtragsnummern", v.error.message);
      for (const r of rows.kundenwuensche ?? []) { delete r.nt_nr; delete r.ursprung_id; }
    } else {
      const erg = (v.data ?? []) as { ursprung: string; nr: number; konflikt: boolean }[];
      eintraege.forEach((e, i) => {
        const nr = erg[i]?.nr;
        if (typeof nr === "number") ntNummern[e.wunschId] = nr;
        if (erg[i]?.konflikt) ntKonflikte++;
      });
      for (const r of rows.kundenwuensche ?? []) {
        const id = r.id as string;
        if (id in ntNummern) { r.nt_nr = ntNummern[id]; r.ursprung_id = eintraege.find((e) => e.wunschId === id)?.ursprung ?? id; }
      }
      const h = await supabase.rpc("abnahme_nt_hoechste", { p_protokoll: doc.id });
      if (!h.error && typeof h.data === "number") ntHoechste = h.data;
      if (ntKonflikte) console.warn("Sync: NT-Nummer beim Abschluss doppelt vergeben (Gerätenummer beibehalten)", { protokoll: doc.id, ntKonflikte });
    }
  }
  // 1.13.0: weitere Nachtragsfotos nur für Nachträge, deren Gerät das Feld `fotos` kennt.
  const wunschFotosVerwaltet = mitWuenschen ? (doc.kundenwuensche ?? []).filter((w) => w.fotos !== undefined).map((w) => w.id) : [];
  const wunschFotoRows = mitWuenschen ? (rows.kundenwunschFotos ?? []) : [];

  for (const [table, list] of [["abnahme_fotos", rows.fotos], ["abnahme_objektfotos", rows.objektfotos ?? []], ["abnahme_kundenwunsch_fotos", wunschFotoRows]] as const) {
    if (!list.length) continue;
    const ex = await supabase.from(table).select("*").eq("protokoll_id", doc.id);
    if (ex.error && table === "abnahme_kundenwunsch_fotos") continue; // vor der Migration
    if (ex.error) return fail(table, ex.error.message);
    const alt = new Map(((ex.data ?? []) as Record<string, unknown>[]).map((r) => [r.id as string, r]));
    for (const r of list) {
      const a = alt.get(r.id as string);
      if (!a) continue;
      if (!r.path_original && a.path_original) r.path_original = a.path_original;
      if (!r.path_thumb && a.path_thumb) r.path_thumb = a.path_thumb;
      // 1.12.0: Prüfpunkt-Zuordnung nicht durch einen Gerätestand ohne das Feld verlieren.
      const altPunkt = (a as Record<string, unknown>).pruefpunkt_id;
      if (table === "abnahme_objektfotos" && !("pruefpunkt_id" in r) && altPunkt) r.pruefpunkt_id = altPunkt;
    }
  }

  const p = await supabase.from("abnahme_protokolle").upsert({
    ...rows.protokoll,
    status: abschluss ? "in_arbeit" : doc.status,
    abgeschlossen_at: null,
    rev: nextRev,
    created_by: existiert ? undefined : (ctx.employee?.id ?? null),
  });
  if (p.error) return fail("Protokoll", p.error.message);

  const tables: [string, Record<string, unknown>[]][] = [
    ["abnahme_raeume", rows.raeume],
    ["abnahme_positionen", rows.positionen],
    ["abnahme_pruefpunkte", rows.pruefpunkte],
    ["abnahme_maengel", rows.maengel],
    ["abnahme_fotos", rows.fotos],
    ["abnahme_objektfotos", rows.objektfotos ?? []],
    ["abnahme_unterschriften", rows.unterschriften],
    ...(mitWuenschen ? ([["abnahme_kundenwuensche", rows.kundenwuensche ?? []]] as [string, Record<string, unknown>[]][]) : []),
  ];
  // Reihenfolge der Abhängigkeiten beim Schreiben: Räume → Positionen → Prüfpunkte → Mängel → Fotos/Unterschriften.
  for (const [table, list] of tables) {
    if (list.length) {
      const r = await supabase.from(table).upsert(list);
      if (r.error) return fail(table, r.error.message);
    }
  }
  // Weitere Nachtragsfotos (nach den Kundenwünschen, Fremdschlüssel). Nur Fotos verwalteter Nachträge werden gelöscht.
  let wunschFotoWarnung = false;
  if (wunschFotosVerwaltet.length) {
    if (wunschFotoRows.length) {
      const r = await supabase.from("abnahme_kundenwunsch_fotos").upsert(wunschFotoRows);
      if (r.error) {
        if (!/abnahme_kundenwunsch_fotos|schema cache|does not exist/i.test(r.error.message)) return fail("Nachtragsfotos", r.error.message);
        wunschFotoWarnung = true; // Migration fehlt: Fotos bleiben im Gerät und kommen mit dem nächsten Sync
      }
    }
    if (!wunschFotoWarnung) {
      const ids = wunschFotoRows.map((r) => r.id as string);
      let q = supabase.from("abnahme_kundenwunsch_fotos").delete().eq("protokoll_id", doc.id).in("wunsch_id", wunschFotosVerwaltet);
      if (ids.length) q = q.not("id", "in", `(${ids.join(",")})`);
      const r = await q;
      if (r.error && !/abnahme_kundenwunsch_fotos|schema cache|does not exist/i.test(r.error.message)) return fail("Nachtragsfotos", r.error.message);
    }
  }
  if (wunschFotoWarnung) console.warn("Sync: Tabelle abnahme_kundenwunsch_fotos fehlt (Migration 20261205 ausführen)", { protokoll: doc.id });

  // Gelöschtes entfernen (umgekehrte Reihenfolge wegen Fremdschlüsseln).
  for (const [table, list] of [...tables].reverse()) {
    const ids = list.map((r) => r.id as string);
    const q = supabase.from(table).delete().eq("protokoll_id", doc.id);
    const r = ids.length ? await q.not("id", "in", `(${ids.join(",")})`) : await q;
    if (r.error) return fail(table, r.error.message);
  }

  if (abschluss) {
    const f = await supabase
      .from("abnahme_protokolle")
      .update({ status: "abgeschlossen", abgeschlossen_at: doc.abgeschlossenAt ?? new Date().toISOString(), pdf_path: doc.pdfPath, pdf_mail_path: doc.pdfMailPath ?? null })
      .eq("id", doc.id);
    if (f.error) return fail("Abschluss", f.error.message);
    // Behebungsliste (Mangel / fehlt / nicht prüfbar) entsteht automatisch beim Abschluss. Ein Fehler hier macht den
    // Sync nicht ungültig: die Liste wird beim ersten Öffnen nachgeholt.
    const b = await erzeugeBehebungsListe(supabase, doc);
    if (b.error) console.error("Behebungsliste:", b.error);
  }
  // Hinweis, wenn Fotos/Unterschriften ohne Speicherpfad ankommen (sie würden in den Tabellen fehlen). Zusätzliches Feld:
  // ältere App-Versionen ignorieren es.
  const warnungen = pfadWarnungen(doc);
  if (warnungen.fotos > 0 || warnungen.unterschriften > 0) console.warn("Sync-Warnung: Einträge ohne Speicherpfad", { protokoll: doc.id, ...warnungen });
  return Response.json({
    ok: true, rev: nextRev, abgeschlossen: abschluss,
    ...(warnungen.fotos > 0 || warnungen.unterschriften > 0 ? { warnungen } : {}),
    // 1.13.0: bestätigte NT-Nummern (Wunsch-ID → Nummer) und höchste Nummer des Zählschlüssels. Ältere Geräte ignorieren das.
    ...(Object.keys(ntNummern).length ? { ntNummern } : {}),
    ...(ntHoechste !== undefined ? { ntHoechste } : {}),
  });
}

/**
 * Löscht alle Abnahme-Testdaten: Protokolle und Regieberichte, deren Kunde mit „TEST –“ beginnt, samt abhängiger Daten
 * (Räume, Positionen, Prüfpunkte, Mängel, Fotos, Unterschriften, Kundenwünsche/Nachträge, Behebungsliste, Versandprotokoll,
 * Stände, PDF-Historie) und aller Dateien unter protokoll/<id>/ bzw. regie/<id>/ im Storage.
 *
 *   node --env-file=.env.local scripts/delete-test-abnahmen.ts                 (zeigt an, fragt nach, löscht)
 *   node --env-file=.env.local scripts/delete-test-abnahmen.ts --nur-anzeigen   (zeigt nur an)
 *
 * Sicherheit: Es wird ausschließlich über die IDs dieser Testdokumente gelöscht. Hängt an einem Testprotokoll ein
 * Nachtrag oder eine 2. Abnahme mit einem anderen Kundennamen, bricht das Skript ab, ohne etwas zu löschen.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET, TEST_LIKE, adminClient, frage, hatFlag, istTestKunde, listeDateien } from "./test-abnahmen/gemeinsam.ts";

type Protokoll = { id: string; kunde: string; status: string; version: number; parent_id: string | null; folge_von: string | null };
type Regie = { id: string; kunde: string; status: string; kommission_nr: string };

async function zaehle(sb: SupabaseClient, tabelle: string, spalte: string, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const r = await sb.from(tabelle).select("*", { count: "exact", head: true }).in(spalte, ids);
  if (r.error) throw new Error(`${tabelle}: ${r.error.message}`);
  return r.count ?? 0;
}

async function main() {
  const sb = adminClient();

  const p = await sb.from("abnahme_protokolle").select("id,kunde,status,version,parent_id,folge_von").like("kunde", TEST_LIKE);
  if (p.error) throw new Error(p.error.message);
  const protokolle = (p.data ?? []) as Protokoll[];
  const r = await sb.from("abnahme_regieberichte").select("id,kunde,status,kommission_nr").like("kunde", TEST_LIKE);
  if (r.error) throw new Error(r.error.message);
  const regie = (r.data ?? []) as Regie[];

  // Abhängige Protokolle (Nachträge über parent_id, 2. Abnahmen über folge_von) müssen ebenfalls Testdaten sein.
  const pIds = protokolle.map((x) => x.id);
  if (pIds.length) {
    const kinder = await sb.from("abnahme_protokolle").select("id,kunde").or(`parent_id.in.(${pIds.join(",")}),folge_von.in.(${pIds.join(",")})`);
    if (kinder.error) throw new Error(kinder.error.message);
    const fremd = (kinder.data ?? []).filter((k) => !istTestKunde(k.kunde));
    if (fremd.length) throw new Error(`Abbruch: ${fremd.length} Protokoll(e) ohne „TEST –“ hängen an Testprotokollen (${fremd.map((k) => k.id).join(", ")}). Bitte von Hand prüfen.`);
  }
  const rIds = regie.map((x) => x.id);

  if (!pIds.length && !rIds.length) {
    console.log("Keine Testdaten („TEST – …“) gefunden. Nichts zu tun.");
    return;
  }

  const dateienP = new Map<string, string[]>();
  for (const id of pIds) dateienP.set(id, await listeDateien(sb, `protokoll/${id}`));
  const dateienR = new Map<string, string[]>();
  for (const id of rIds) dateienR.set(id, await listeDateien(sb, `regie/${id}`));

  const zeilen = [];
  for (const x of protokolle) {
    const ids = [x.id];
    zeilen.push({
      typ: "Abnahme", kunde: x.kunde, status: x.status, id: x.id,
      "Räume": await zaehle(sb, "abnahme_raeume", "protokoll_id", ids),
      "Mängel": await zaehle(sb, "abnahme_maengel", "protokoll_id", ids),
      "Kundenw.": await zaehle(sb, "abnahme_kundenwuensche", "protokoll_id", ids),
      "Behebung": await zaehle(sb, "abnahme_behebung", "protokoll_id", ids),
      "Versand": await zaehle(sb, "abnahme_versand", "dokument_id", ids),
      "Dateien": dateienP.get(x.id)!.length,
    });
  }
  for (const x of regie) {
    zeilen.push({
      typ: "Regiebericht", kunde: x.kunde, status: x.status, id: x.id,
      "Räume": 0, "Mängel": 0, "Kundenw.": 0, "Behebung": 0,
      "Versand": await zaehle(sb, "abnahme_versand", "dokument_id", [x.id]),
      "Dateien": dateienR.get(x.id)!.length,
      "Zeilen": await zaehle(sb, "abnahme_regie_zeilen", "regiebericht_id", [x.id]),
    });
  }
  console.log("\nDiese Testdaten werden gelöscht (inkl. aller abhängigen Zeilen und Dateien):");
  console.table(zeilen);

  if (hatFlag("nur-anzeigen")) {
    console.log("--nur-anzeigen: nichts gelöscht.");
    return;
  }
  const antwort = await frage(`\n${pIds.length} Protokoll(e) und ${rIds.length} Regiebericht(e) endgültig löschen? Zum Bestätigen „ja“ eingeben: `);
  if (antwort.toLowerCase() !== "ja") {
    console.log("Abgebrochen, nichts gelöscht.");
    return;
  }

  // Versandprotokoll hat keinen Fremdschlüssel → zuerst.
  for (const [typ, ids] of [["abnahme", pIds], ["regie", rIds]] as const) {
    if (!ids.length) continue;
    const d = await sb.from("abnahme_versand").delete().eq("dokument_typ", typ).in("dokument_id", ids);
    if (d.error) throw new Error(`Versand: ${d.error.message}`);
  }
  // Archiv-Protokoll: nur Einträge, die ausschließlich Testprotokolle betreffen.
  if (pIds.length) {
    const a = await sb.from("abnahme_archiv_log").delete().containedBy("protokoll_ids", pIds);
    if (a.error) throw new Error(`Archiv-Protokoll: ${a.error.message}`);
  }

  // Protokolle: Nachträge vor ihrer Vorversion (parent_id ist „restrict“); alle Kindtabellen hängen per Cascade daran.
  let rest = [...protokolle];
  while (rest.length) {
    const eltern = new Set(rest.map((x) => x.parent_id).filter(Boolean));
    const jetzt = rest.filter((x) => !eltern.has(x.id));
    if (!jetzt.length) throw new Error("Zyklische parent_id-Kette, Abbruch.");
    const d = await sb.from("abnahme_protokolle").delete().in("id", jetzt.map((x) => x.id));
    if (d.error) throw new Error(`Protokolle: ${d.error.message}`);
    rest = rest.filter((x) => eltern.has(x.id));
  }
  if (rIds.length) {
    const d = await sb.from("abnahme_regieberichte").delete().in("id", rIds);
    if (d.error) throw new Error(`Regieberichte: ${d.error.message}`);
  }

  const alle = [...dateienP.values(), ...dateienR.values()].flat();
  for (let i = 0; i < alle.length; i += 100) {
    const rm = await sb.storage.from(BUCKET).remove(alle.slice(i, i + 100));
    if (rm.error) throw new Error(`Storage: ${rm.error.message}`);
  }

  // Kontrolle
  const [np, nr] = await Promise.all([
    sb.from("abnahme_protokolle").select("id", { count: "exact", head: true }).like("kunde", TEST_LIKE),
    sb.from("abnahme_regieberichte").select("id", { count: "exact", head: true }).like("kunde", TEST_LIKE),
  ]);
  let restDateien = 0;
  for (const id of pIds) restDateien += (await listeDateien(sb, `protokoll/${id}`)).length;
  for (const id of rIds) restDateien += (await listeDateien(sb, `regie/${id}`)).length;
  console.log(`\nGelöscht: ${pIds.length} Protokoll(e), ${rIds.length} Regiebericht(e), ${alle.length} Datei(en).`);
  console.log(`Kontrolle: noch ${np.count ?? "?"} Test-Protokolle, ${nr.count ?? "?"} Test-Regieberichte, ${restDateien} Dateien.`);
}

main().catch((e) => {
  console.error(`\nFehler: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});

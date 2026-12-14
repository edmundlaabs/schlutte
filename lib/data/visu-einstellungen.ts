import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalisiereEinstellungen, type VisuEinstellungen } from "@/lib/visu/einstellungen";
import { istTabelleFehlt } from "@/lib/data/update-mailings";

/**
 * Einstellungen der App Visu (Tabelle visu_einstellungen, eine Zeile).
 * Lesen mit der Sitzung (RLS: has_app_access('visu')), Schreiben nur mit Service-Role; die Rolle prüft die Server Action.
 */

export type EinstellungenLaden = { einstellungen: VisuEinstellungen; tabelleFehlt: boolean; aktualisiertAm: string | null };

export async function ladeEinstellungen(): Promise<EinstellungenLaden> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("visu_einstellungen").select("daten, aktualisiert_am").eq("id", 1).maybeSingle();
  if (error) {
    if (istTabelleFehlt(error)) return { einstellungen: normalisiereEinstellungen({}), tabelleFehlt: true, aktualisiertAm: null };
    throw new Error(`Einstellungen konnten nicht geladen werden: ${error.message}`);
  }
  return { einstellungen: normalisiereEinstellungen(data?.daten ?? {}), tabelleFehlt: false, aktualisiertAm: data?.aktualisiert_am ?? null };
}

export async function speichereEinstellungen(einstellungen: VisuEinstellungen, employeeId: string | null): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("visu_einstellungen")
    .upsert({ id: 1, daten: einstellungen, aktualisiert_von: employeeId, aktualisiert_am: new Date().toISOString() });
  if (error) throw new Error(`Einstellungen konnten nicht gespeichert werden: ${error.message}`);
}

/** Summe der Kosten (USD) aller Versionen seit einem Tag (YYYY-MM-DD, Europe/Berlin ≈ UTC-Tagesgrenze reicht hier). */
export async function kostenSeit(tag: string | null): Promise<number> {
  const supabase = await createClient();
  let abfrage = supabase.from("visu_versionen").select("kosten_usd").not("kosten_usd", "is", null);
  if (tag) abfrage = abfrage.gte("created_at", `${tag}T00:00:00Z`);
  const { data, error } = await abfrage.limit(100_000);
  if (error) {
    if (istTabelleFehlt(error)) return 0;
    throw new Error(`Kosten konnten nicht gelesen werden: ${error.message}`);
  }
  return (data ?? []).reduce((summe, z) => summe + Number(z.kosten_usd ?? 0), 0);
}

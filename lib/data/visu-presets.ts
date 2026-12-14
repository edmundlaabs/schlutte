import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { istTabelleFehlt } from "@/lib/data/update-mailings";
import { inhaltGleich, type PresetEingabe, type PresetKategorie, type VisuPreset } from "@/lib/visu/presets";

/**
 * Presets der App Visu (Tabelle visu_presets). Lesen mit der Sitzung (RLS), Schreiben mit Service-Role
 * (nur CEO/Admin, geprüft in der Server Action). Inhaltliche Änderung = neue Version, die alte bleibt erhalten.
 */

const SPALTEN = "id, kategorie, name, beschreibung, prompt_en, version, vorgaenger_id, aktiv, sortierung, created_by, created_at";

export async function ladeAllePresets(): Promise<{ presets: VisuPreset[]; tabelleFehlt: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("visu_presets").select(SPALTEN).order("created_at", { ascending: true });
  if (error) {
    if (istTabelleFehlt(error)) return { presets: [], tabelleFehlt: true };
    throw new Error(`Presets konnten nicht geladen werden: ${error.message}`);
  }
  return { presets: (data ?? []) as VisuPreset[], tabelleFehlt: false };
}

export async function legePresetAn(e: PresetEingabe, employeeId: string | null): Promise<VisuPreset> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("visu_presets")
    .insert({
      kategorie: e.kategorie as PresetKategorie,
      name: e.name.trim(),
      beschreibung: e.beschreibung.trim(),
      prompt_en: e.prompt_en.trim(),
      sortierung: Number(e.sortierung),
      aktiv: e.aktiv,
      created_by: employeeId,
    })
    .select(SPALTEN)
    .single();
  if (error) throw new Error(`Preset konnte nicht angelegt werden: ${error.message}`);
  return data as VisuPreset;
}

/**
 * Preset ändern. Gleicher Inhalt → nur aktiv/Sortierung an der aktuellen Zeile. Anderer Inhalt → neue Version
 * (Nachfolger, alte Zeile bleibt unverändert). Ein Unique-Index auf vorgaenger_id verhindert zwei Nachfolger
 * (parallele Bearbeitung) – dann kommt eine verständliche Meldung.
 */
export async function aenderePreset(id: string, e: PresetEingabe, employeeId: string | null): Promise<{ preset: VisuPreset; neueVersion: boolean }> {
  const admin = createAdminClient();
  const { data: alt, error: e1 } = await admin.from("visu_presets").select(SPALTEN).eq("id", id).maybeSingle();
  if (e1) throw new Error(`Preset konnte nicht geladen werden: ${e1.message}`);
  if (!alt) throw new Error("Dieses Preset gibt es nicht mehr.");
  const { count } = await admin.from("visu_presets").select("id", { count: "exact", head: true }).eq("vorgaenger_id", id);
  if ((count ?? 0) > 0) throw new Error("Dieses Preset wurde inzwischen geändert. Bitte die Seite neu laden.");
  const vorher = alt as VisuPreset;

  if (inhaltGleich(vorher, e)) {
    const { data, error } = await admin
      .from("visu_presets")
      .update({ aktiv: e.aktiv, sortierung: Number(e.sortierung) })
      .eq("id", id)
      .select(SPALTEN)
      .single();
    if (error) throw new Error(`Preset konnte nicht gespeichert werden: ${error.message}`);
    return { preset: data as VisuPreset, neueVersion: false };
  }

  const { data, error } = await admin
    .from("visu_presets")
    .insert({
      kategorie: vorher.kategorie,
      name: e.name.trim(),
      beschreibung: e.beschreibung.trim(),
      prompt_en: e.prompt_en.trim(),
      sortierung: Number(e.sortierung),
      aktiv: e.aktiv,
      version: vorher.version + 1,
      vorgaenger_id: vorher.id,
      created_by: employeeId,
    })
    .select(SPALTEN)
    .single();
  if (error) {
    if (error.code === "23505") throw new Error("Dieses Preset wurde inzwischen geändert. Bitte die Seite neu laden.");
    throw new Error(`Neue Version konnte nicht angelegt werden: ${error.message}`);
  }
  return { preset: data as VisuPreset, neueVersion: true };
}

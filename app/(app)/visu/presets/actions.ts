"use server";

import { revalidatePath } from "next/cache";
import { requireAppAccess } from "@/lib/auth/app-access";
import { aenderePreset, legePresetAn } from "@/lib/data/visu-presets";
import { pruefePreset, type PresetEingabe } from "@/lib/visu/presets";

export type PresetErgebnis = { ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> };

/** Preset anlegen (id = null) oder ändern – nur CEO/Admin. Inhaltliche Änderung = neue Version. */
export async function speicherePresetAction(id: string | null, eingabe: PresetEingabe): Promise<PresetErgebnis> {
  const ctx = await requireAppAccess("visu");
  if (!ctx.isFinance) return { ok: false, error: "Nur CEO und Admin dürfen Presets ändern." };
  const e: PresetEingabe = {
    kategorie: String(eingabe.kategorie ?? ""),
    name: String(eingabe.name ?? ""),
    beschreibung: String(eingabe.beschreibung ?? ""),
    prompt_en: String(eingabe.prompt_en ?? ""),
    sortierung: eingabe.sortierung ?? 0,
    aktiv: eingabe.aktiv !== false,
  };
  const fieldErrors = pruefePreset(e);
  if (Object.keys(fieldErrors).length) return { ok: false, error: "Bitte die markierten Felder prüfen.", fieldErrors };
  try {
    if (!id) {
      const p = await legePresetAn(e, ctx.employee?.id ?? null);
      revalidatePath("/visu", "layout");
      return { ok: true, message: `„${p.name}“ angelegt.` };
    }
    const { preset, neueVersion } = await aenderePreset(id, e, ctx.employee?.id ?? null);
    revalidatePath("/visu", "layout");
    return { ok: true, message: neueVersion ? `„${preset.name}“ als Version ${preset.version} gespeichert, die alte bleibt erhalten.` : `„${preset.name}“ gespeichert.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Speichern fehlgeschlagen." };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { requireAppAccess } from "@/lib/auth/app-access";
import { speichereEinstellungen } from "@/lib/data/visu-einstellungen";
import { normalisiereEinstellungen, pruefeEinstellungen, type VisuEinstellungen } from "@/lib/visu/einstellungen";

export type EinstellungenErgebnis = { ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string>; einstellungen?: VisuEinstellungen };

/** Formularwerte; `parameter` der Modelle kommt als JSON-Text. */
export type EinstellungenEingabe = Record<string, unknown> & { modelle: (Record<string, unknown> & { parameter: string })[] };

/** Einstellungen speichern – nur CEO/Admin (hier geprüft; die Tabelle ist für Nutzer schreibgeschützt). */
export async function speichereEinstellungenAction(eingabe: EinstellungenEingabe): Promise<EinstellungenErgebnis> {
  const ctx = await requireAppAccess("visu");
  if (!ctx.isFinance) return { ok: false, error: "Nur CEO und Admin dürfen die Einstellungen ändern." };

  const fieldErrors: Record<string, string> = {};
  const modelle = (Array.isArray(eingabe.modelle) ? eingabe.modelle : []).map((m, i) => {
    let parameter: unknown = {};
    const text = typeof m.parameter === "string" ? m.parameter.trim() : "";
    if (text) {
      try {
        parameter = JSON.parse(text);
        if (typeof parameter !== "object" || parameter === null || Array.isArray(parameter)) throw new Error();
      } catch {
        fieldErrors[`modell_${i}`] = "Parameter müssen ein JSON-Objekt sein, z. B. {\"aspect_ratio\": \"auto\"}.";
      }
    }
    return { ...m, parameter };
  });
  const roh = { ...eingabe, modelle };
  Object.assign(fieldErrors, pruefeEinstellungen(roh));
  if (modelle.length === 0) fieldErrors.modelle = "Mindestens ein Modell angeben.";
  if (Object.keys(fieldErrors).length) return { ok: false, error: "Bitte die markierten Felder prüfen.", fieldErrors };

  const einstellungen = normalisiereEinstellungen(roh);
  if (!einstellungen.modelle.some((m) => m.aktiv)) return { ok: false, error: "Mindestens ein Modell muss aktiv sein.", fieldErrors: { modelle: "Mindestens ein Modell aktiv." } };
  try {
    await speichereEinstellungen(einstellungen, ctx.employee?.id ?? null);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Speichern fehlgeschlagen." };
  }
  revalidatePath("/visu", "layout");
  return { ok: true, message: "Einstellungen gespeichert.", einstellungen };
}

import type { VisuEinstellungen, VisuModell } from "./einstellungen.ts";
import { aktuelleFassungen, neuesteFassung, type VisuPreset } from "./presets.ts";
import { bauePrompt } from "./prompt.ts";

/**
 * Aufträge der App Visu (rein, getestet): Presets je Ansicht auflösen, Prompt und Snapshot bilden, Modelle wählen,
 * Kosten schätzen. Der Snapshot hält fest, mit welchen Preset-Fassungen eine Version gerechnet wurde.
 */

export type PresetWahl = { boden_id?: string | null; wand_id?: string | null; licht_id?: string | null };
type Kat = "boden" | "wand" | "licht";

export type AufgeloestePresets = { basis: VisuPreset; boden: VisuPreset; wand: VisuPreset; licht: VisuPreset; verschaerfung: VisuPreset | null };

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Projekt-Presets, überschrieben durch die Ansicht. Gespeicherte IDs zeigen ggf. auf ältere Fassungen → neueste aktive. */
export function loesePresetsAuf(alle: readonly VisuPreset[], projekt: unknown, override: unknown): AufgeloestePresets {
  const p = obj(projekt), o = obj(override);
  const aktuell = aktuelleFassungen(alle).filter((x) => x.aktiv);
  const erste = (kat: string) => aktuell.find((x) => x.kategorie === kat) ?? null;
  const waehle = (kat: Kat): VisuPreset => {
    for (const quelle of [o[`${kat}_id`], p[`${kat}_id`]]) {
      if (typeof quelle !== "string") continue;
      const f = neuesteFassung(alle, quelle);
      if (f && f.aktiv && f.kategorie === kat) return f;
    }
    const e = erste(kat);
    if (!e) throw new Error(`Kein aktives Preset für ${kat === "boden" ? "Boden" : kat === "wand" ? "Wand" : "Licht"}.`);
    return e;
  };
  const basis = erste("basis");
  if (!basis) throw new Error("Kein aktiver Basis-Prompt.");
  return { basis, boden: waehle("boden"), wand: waehle("wand"), licht: waehle("licht"), verschaerfung: erste("verschaerfung") };
}

export type Snapshot = Record<"basis" | Kat, { id: string; version: number; name: string }> & { hinweis: string | null; verschaerfung?: { id: string; version: number } | null };

export function baueAuftrag(p: AufgeloestePresets, hinweis: string | null, retry?: { befunde: readonly string[] } | null): { prompt: string; snapshot: Snapshot } {
  const kurz = (x: VisuPreset) => ({ id: x.id, version: x.version, name: x.name });
  const prompt = bauePrompt({
    basis: p.basis.prompt_en, boden: p.boden.prompt_en, wand: p.wand.prompt_en, licht: p.licht.prompt_en, hinweis,
    verschaerfung: retry && p.verschaerfung ? p.verschaerfung.prompt_en : null, befunde: retry?.befunde,
  });
  const snapshot: Snapshot = { basis: kurz(p.basis), boden: kurz(p.boden), wand: kurz(p.wand), licht: kurz(p.licht), hinweis: hinweis?.trim() || null };
  if (retry && p.verschaerfung) snapshot.verschaerfung = { id: p.verschaerfung.id, version: p.verschaerfung.version };
  return { prompt, snapshot };
}

/** Modelle eines Projekts: nur aktive aus den Einstellungen, in der Reihenfolge der Einstellungen. Leer → Standard-Modelle. */
export function projektModelle(e: Pick<VisuEinstellungen, "modelle" | "standard_modelle">, keys: readonly string[] | null | undefined): VisuModell[] {
  const aktiv = e.modelle.filter((m) => m.aktiv);
  const wahl = new Set((keys?.length ? keys : e.standard_modelle) ?? []);
  return aktiv.filter((m) => wahl.has(m.key));
}

/** Geschätzte Kosten in USD (Preis je Bild × Ansichten). */
export function schaetzeKosten(modelle: readonly Pick<VisuModell, "preis_usd">[], ansichten: number): number {
  const je = modelle.reduce((s, m) => s + (Number.isFinite(m.preis_usd) ? m.preis_usd : 0), 0);
  return Math.round(je * Math.max(0, ansichten) * 10000) / 10000;
}

/** Wie viele wartende Aufträge jetzt starten dürfen. */
export function freiePlaetze(maxParallel: number, laufend: number, wartend: number): number {
  const max = Number.isInteger(maxParallel) && maxParallel > 0 ? maxParallel : 1;
  return Math.max(0, Math.min(wartend, max - laufend));
}

export function formatUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return `${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 })} $`;
}

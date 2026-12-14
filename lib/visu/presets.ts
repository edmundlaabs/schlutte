/**
 * Presets der App Visu (Tabelle visu_presets). Rein, ohne Server-Abhängigkeiten.
 * Versionierung: Ändern legt eine neue Zeile mit `vorgaenger_id` an; die alte bleibt für die Nachvollziehbarkeit
 * (jede Version speichert zusätzlich ihren Preset-Snapshot). „Aktuell“ = Zeile ohne Nachfolger.
 */

export type PresetKategorie = "boden" | "wand" | "licht" | "basis" | "verschaerfung";

export const PRESET_KATEGORIEN: readonly { key: PresetKategorie; titel: string; hilfe: string }[] = [
  { key: "boden", titel: "Boden", hilfe: "Ersetzt nur die Bodenfläche. Wird in {boden_prompt} eingesetzt." },
  { key: "wand", titel: "Wand und Decke", hilfe: "Oberfläche von Wand und Decke, Farbe bleibt. Wird in {wand_prompt} eingesetzt." },
  { key: "licht", titel: "Licht", hilfe: "Lichtstimmung ohne neue Lichtquellen. Wird in {licht_prompt} eingesetzt." },
  { key: "basis", titel: "Basis-Prompt", hilfe: "Fester Rahmen mit den Platzhaltern {ansicht_hinweis}, {boden_prompt}, {wand_prompt}, {licht_prompt}." },
  { key: "verschaerfung", titel: "Verschärfung", hilfe: "Wird beim automatischen Neurechnen angehängt; {qc_befunde} = Befunde der Prüfung." },
];

export type VisuPreset = {
  id: string;
  kategorie: PresetKategorie;
  name: string;
  beschreibung: string;
  prompt_en: string;
  version: number;
  vorgaenger_id: string | null;
  aktiv: boolean;
  sortierung: number;
  created_by: string | null;
  created_at: string;
};

export function istKategorie(v: unknown): v is PresetKategorie {
  return typeof v === "string" && PRESET_KATEGORIEN.some((k) => k.key === v);
}

/** Pflicht-Platzhalter je Kategorie (ohne sie würde der Zusammenbau Teile still weglassen). */
export const PFLICHT_PLATZHALTER: Record<PresetKategorie, readonly string[]> = {
  basis: ["{boden_prompt}", "{wand_prompt}", "{licht_prompt}"],
  verschaerfung: ["{qc_befunde}"],
  boden: [],
  wand: [],
  licht: [],
};

/** Aktuelle Fassungen: Zeilen, auf die kein anderer Eintrag als Vorgänger zeigt. */
export function aktuelleFassungen(alle: readonly VisuPreset[]): VisuPreset[] {
  const ersetzt = new Set(alle.map((p) => p.vorgaenger_id).filter((id): id is string => Boolean(id)));
  return alle
    .filter((p) => !ersetzt.has(p.id))
    .sort((a, b) => a.sortierung - b.sortierung || a.name.localeCompare(b.name, "de"));
}

/** Alle Fassungen eines Presets (älteste zuerst), ausgehend von irgendeiner Fassung der Kette. */
export function verlauf(alle: readonly VisuPreset[], id: string): VisuPreset[] {
  const nachId = new Map(alle.map((p) => [p.id, p]));
  const nachVorgaenger = new Map(alle.filter((p) => p.vorgaenger_id).map((p) => [p.vorgaenger_id as string, p]));
  let start = nachId.get(id);
  const gesehen = new Set<string>();
  while (start?.vorgaenger_id && nachId.has(start.vorgaenger_id) && !gesehen.has(start.id)) {
    gesehen.add(start.id);
    start = nachId.get(start.vorgaenger_id);
  }
  const kette: VisuPreset[] = [];
  const besucht = new Set<string>();
  for (let p = start; p && !besucht.has(p.id); p = nachVorgaenger.get(p.id)) {
    besucht.add(p.id);
    kette.push(p);
  }
  return kette;
}

export type PresetEingabe = { kategorie: string; name: string; beschreibung: string; prompt_en: string; sortierung: number | string; aktiv: boolean };

/** Feldfehler eines Preset-Formulars. Leer = gültig. */
export function pruefePreset(e: PresetEingabe): Record<string, string> {
  const f: Record<string, string> = {};
  if (!istKategorie(e.kategorie)) f.kategorie = "Bitte eine Kategorie wählen.";
  if (!e.name.trim()) f.name = "Bitte einen Namen angeben.";
  else if (e.name.trim().length > 80) f.name = "Höchstens 80 Zeichen.";
  if (e.beschreibung.length > 300) f.beschreibung = "Höchstens 300 Zeichen.";
  const prompt = e.prompt_en.trim();
  if (!prompt) f.prompt_en = "Bitte den englischen Prompt-Text angeben.";
  else if (prompt.length > 4000) f.prompt_en = "Höchstens 4000 Zeichen.";
  else if (istKategorie(e.kategorie)) {
    const fehlt = PFLICHT_PLATZHALTER[e.kategorie].filter((p) => !prompt.includes(p));
    if (fehlt.length) f.prompt_en = `Es fehlt: ${fehlt.join(", ")}.`;
  }
  const sort = Number(e.sortierung);
  if (!Number.isInteger(sort) || sort < -999 || sort > 999) f.sortierung = "Ganze Zahl zwischen −999 und 999.";
  return f;
}

/** Ist die Eingabe inhaltlich gleich (dann keine neue Version, nur aktiv/Sortierung ändern)? */
export function inhaltGleich(p: Pick<VisuPreset, "name" | "beschreibung" | "prompt_en">, e: Pick<PresetEingabe, "name" | "beschreibung" | "prompt_en">): boolean {
  return p.name === e.name.trim() && p.beschreibung === e.beschreibung.trim() && p.prompt_en === e.prompt_en.trim();
}

/** Neueste Fassung zu einer beliebigen Fassung (z. B. gespeicherter Standard, der inzwischen geändert wurde). */
export function neuesteFassung(alle: readonly VisuPreset[], id: string | null | undefined): VisuPreset | null {
  if (!id) return null;
  const kette = verlauf(alle, id);
  return kette.length ? kette[kette.length - 1] : null;
}

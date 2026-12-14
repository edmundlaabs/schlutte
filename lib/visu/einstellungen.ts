/**
 * Einstellungen der App Visu (eine Zeile `visu_einstellungen.daten`, jsonb).
 * Rein, ohne Server-Abhängigkeiten: Standardwerte, Normalisierung beliebiger Eingaben, Prüfung.
 * Fehlende oder ungültige Werte fallen beim Lesen auf den Standard zurück (die Zeile startet als `{}`).
 */

/** Ein Bildmodell der Higgsfield-API. Mehrere Modelle rechnen dieselbe Ansicht parallel (Vergleich). */
export type VisuModell = {
  /** Eigener, stabiler Schlüssel (steht in visu_versionen.modell und visu_projekte.modelle). */
  key: string;
  /** Anzeigename, z. B. „Seedream 5.0 Pro“. */
  label: string;
  /** Pfad der Higgsfield-API, z. B. „bytedance/seedream/v5.0/pro/edit“. */
  modell_id: string;
  /** Auflösung im Wert der API, z. B. „2k“, „4k“. */
  aufloesung: string;
  /** Zusätzliche Felder des Request-Bodys (ohne prompt/image_urls/resolution). */
  parameter: Record<string, unknown>;
  /** Preisschätzung je Bild in USD (Fallback, wenn /estimate nicht antwortet). */
  preis_usd: number;
  aktiv: boolean;
};

export type StandardPresets = { boden: string | null; wand: string | null; licht: string | null };

export type VisuEinstellungen = {
  modelle: VisuModell[];
  /** Modelle, die ein neues Projekt vorausgewählt rechnet. */
  standard_modelle: string[];
  ausgabeformat: "png";
  max_parallel: number;
  /** Bestätigung vor „Alle rechnen“ ab diesem Betrag; null = nie nachfragen. */
  kosten_bestaetigung_ab_usd: number | null;
  /** Hinweis, wenn die Ausgaben des laufenden Monats diesen Betrag überschreiten; null = kein Budget. */
  monatsbudget_usd: number | null;
  /**
   * Hinweis, wenn das geschätzte Higgsfield-Guthaben unter diesen Anteil (Prozent) des aufgeladenen Betrags fällt.
   * Die API liefert kein Guthaben: geschätzt = aufgeladen − Kosten aller Versionen seit dem Aufladedatum.
   */
  guthaben_warnung_prozent: number;
  /** Zuletzt aufgeladener Stand in USD (100 %); null = keine Guthaben-Warnung. */
  guthaben_aufgeladen_usd: number | null;
  /** Datum der Aufladung (YYYY-MM-DD); Kosten ab diesem Tag zählen. */
  guthaben_aufgeladen_am: string | null;
  auto_qc: boolean;
  auto_retry: boolean;
  /** Mindest-Übereinstimmung der Kanten außerhalb des Bodens (0–1); darunter „Warnung: Geometrie“. */
  qc_kanten_schwelle: number;
  standard_presets: StandardPresets;
  dateiname_schema: string;
  aufbewahrung_tage_zwischenstaende: number;
  mail_bei_fertig: boolean;
};

/**
 * Startwerte der Modelle (Higgsfield-API, Schemas laut open.higgsfield.ai/models/<id>/api-reference, Stand 14.12.2026).
 * Nano Banana (Google) ist in der Higgsfield-API nicht verfügbar. `aspect_ratio: "auto"` muss ausdrücklich gesetzt werden
 * (Seedream hat sonst 1:1 als Standard).
 */
export const STANDARD_MODELLE: readonly VisuModell[] = [
  {
    key: "seedream", label: "Seedream 5.0 Pro", modell_id: "bytedance/seedream/v5.0/pro/edit", aufloesung: "2k",
    parameter: { aspect_ratio: "auto" }, preis_usd: 0.108, aktiv: true,
  },
  {
    key: "kling", label: "Kling Image 4.0", modell_id: "kling-image/v4.0/edit", aufloesung: "4k",
    parameter: { aspect_ratio: "auto" }, preis_usd: 0.094, aktiv: true,
  },
  {
    key: "grok", label: "Grok Imagine 2.0", modell_id: "xai/grok-imagine-image-2.0", aufloesung: "2k",
    parameter: { aspect_ratio: "auto", quality: "medium" }, preis_usd: 0.08, aktiv: false,
  },
];

export const STANDARD_EINSTELLUNGEN: VisuEinstellungen = {
  modelle: STANDARD_MODELLE.map((m) => ({ ...m, parameter: { ...m.parameter } })),
  standard_modelle: STANDARD_MODELLE.map((m) => m.key),
  ausgabeformat: "png",
  max_parallel: 6,
  kosten_bestaetigung_ab_usd: null,
  monatsbudget_usd: null,
  guthaben_warnung_prozent: 20,
  guthaben_aufgeladen_usd: null,
  guthaben_aufgeladen_am: null,
  auto_qc: true,
  auto_retry: true,
  qc_kanten_schwelle: 0.6,
  standard_presets: { boden: null, wand: null, licht: null },
  dateiname_schema: "{Kommission}_{Ansicht}_V{n}",
  aufbewahrung_tage_zwischenstaende: 90,
  mail_bei_fertig: false,
};

const KEY_MUSTER = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MODELL_ID_MUSTER = /^[a-z0-9][a-z0-9._\/-]{1,119}$/i;
const AUFLOESUNG_MUSTER = /^[0-9]{1,2}(\.[0-9])?k$/i;

function zahl(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function zahlOderNull(v: unknown, min: number, max: number, fallback: number | null): number | null {
  if (v === null || v === "") return null;
  if (v === undefined) return fallback;
  const n = zahl(v, min, max, NaN);
  return Number.isFinite(n) ? n : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function idOderNull(v: unknown): string | null {
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

function istDatum(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

function istObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Ein Modell aus beliebiger Eingabe; null, wenn Pflichtangaben fehlen oder ungültig sind. */
export function normalisiereModell(raw: unknown): VisuModell | null {
  if (!istObjekt(raw)) return null;
  const key = typeof raw.key === "string" ? raw.key.trim().toLowerCase() : "";
  const label = typeof raw.label === "string" ? raw.label.trim().slice(0, 60) : "";
  const modellId = typeof raw.modell_id === "string" ? raw.modell_id.trim().replace(/^\/+/, "") : "";
  const aufloesung = typeof raw.aufloesung === "string" ? raw.aufloesung.trim().toLowerCase() : "";
  if (!KEY_MUSTER.test(key) || !label || !MODELL_ID_MUSTER.test(modellId) || !AUFLOESUNG_MUSTER.test(aufloesung)) return null;
  const parameter = istObjekt(raw.parameter) ? { ...raw.parameter } : {};
  // Diese Felder setzt immer der Server (Prompt, Bild, Auflösung) – nie über Parameter überschreibbar.
  for (const gesperrt of ["prompt", "image_urls", "image_url", "resolution"]) delete parameter[gesperrt];
  return {
    key, label, modell_id: modellId, aufloesung, parameter,
    preis_usd: zahl(raw.preis_usd, 0, 50, 0),
    aktiv: bool(raw.aktiv, true),
  };
}

/** Gespeicherte Daten → vollständige Einstellungen (unbekannte Felder fallen weg, ungültige auf den Standard). */
export function normalisiereEinstellungen(raw: unknown): VisuEinstellungen {
  const d = istObjekt(raw) ? raw : {};
  const s = STANDARD_EINSTELLUNGEN;

  let modelle = s.modelle;
  if (Array.isArray(d.modelle)) {
    const gesehen = new Set<string>();
    modelle = d.modelle.flatMap((m) => {
      const n = normalisiereModell(m);
      if (!n || gesehen.has(n.key)) return [];
      gesehen.add(n.key);
      return [n];
    });
  }
  const keys = new Set(modelle.map((m) => m.key));
  const standardModelle = Array.isArray(d.standard_modelle)
    ? d.standard_modelle.filter((k): k is string => typeof k === "string" && keys.has(k))
    : s.standard_modelle.filter((k) => keys.has(k));

  const sp = istObjekt(d.standard_presets) ? d.standard_presets : {};
  const schema = typeof d.dateiname_schema === "string" && d.dateiname_schema.trim() ? d.dateiname_schema.trim().slice(0, 120) : s.dateiname_schema;

  return {
    modelle,
    standard_modelle: [...new Set(standardModelle)],
    ausgabeformat: "png",
    max_parallel: Math.round(zahl(d.max_parallel, 1, 32, s.max_parallel)),
    kosten_bestaetigung_ab_usd: zahlOderNull(d.kosten_bestaetigung_ab_usd, 0, 100_000, s.kosten_bestaetigung_ab_usd),
    monatsbudget_usd: zahlOderNull(d.monatsbudget_usd, 0, 1_000_000, s.monatsbudget_usd),
    guthaben_warnung_prozent: zahl(d.guthaben_warnung_prozent, 0, 100, s.guthaben_warnung_prozent),
    guthaben_aufgeladen_usd: zahlOderNull(d.guthaben_aufgeladen_usd, 0, 1_000_000, s.guthaben_aufgeladen_usd),
    guthaben_aufgeladen_am: istDatum(d.guthaben_aufgeladen_am) ? d.guthaben_aufgeladen_am : s.guthaben_aufgeladen_am,
    auto_qc: bool(d.auto_qc, s.auto_qc),
    auto_retry: bool(d.auto_retry, s.auto_retry),
    qc_kanten_schwelle: zahl(d.qc_kanten_schwelle, 0, 1, s.qc_kanten_schwelle),
    standard_presets: { boden: idOderNull(sp.boden), wand: idOderNull(sp.wand), licht: idOderNull(sp.licht) },
    dateiname_schema: schema,
    aufbewahrung_tage_zwischenstaende: Math.round(zahl(d.aufbewahrung_tage_zwischenstaende, 7, 3650, s.aufbewahrung_tage_zwischenstaende)),
    mail_bei_fertig: bool(d.mail_bei_fertig, s.mail_bei_fertig),
  };
}

/** Feldfehler für das Formular (Eingabe vor dem Normalisieren). Leer = gültig. */
export function pruefeEinstellungen(roh: Record<string, unknown>): Record<string, string> {
  const fehler: Record<string, string> = {};
  const nummer = (key: string, min: number, max: number, leerErlaubt = false) => {
    const v = roh[key];
    if ((v === "" || v === null || v === undefined) && leerErlaubt) return;
    const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
    if (!Number.isFinite(n) || n < min || n > max) fehler[key] = `Bitte eine Zahl zwischen ${min} und ${max.toLocaleString("de-DE")} eingeben.`;
  };
  nummer("max_parallel", 1, 32);
  nummer("kosten_bestaetigung_ab_usd", 0, 100_000, true);
  nummer("monatsbudget_usd", 0, 1_000_000, true);
  nummer("guthaben_warnung_prozent", 0, 100);
  nummer("guthaben_aufgeladen_usd", 0, 1_000_000, true);
  const am = roh.guthaben_aufgeladen_am;
  if (am !== "" && am !== null && am !== undefined && !istDatum(am)) fehler.guthaben_aufgeladen_am = "Bitte ein Datum angeben.";
  nummer("qc_kanten_schwelle", 0, 1);
  nummer("aufbewahrung_tage_zwischenstaende", 7, 3650);
  const schema = String(roh.dateiname_schema ?? "").trim();
  if (!schema) fehler.dateiname_schema = "Bitte ein Schema angeben.";
  else if (!schema.includes("{n}")) fehler.dateiname_schema = "Das Schema braucht {n} (Versionsnummer), sonst überschreiben sich Dateien.";
  else if (!schema.includes("{Ansicht}")) fehler.dateiname_schema = "Das Schema braucht {Ansicht}, sonst heißen alle Ansichten gleich.";
  if (Array.isArray(roh.modelle)) {
    const keys = new Set<string>();
    roh.modelle.forEach((m, i) => {
      const n = normalisiereModell(m);
      if (!n) fehler[`modell_${i}`] = "Schlüssel (a–z, 0–9, -), Name, Modell-ID und Auflösung (z. B. 2k, 4k) angeben.";
      else if (keys.has(n.key)) fehler[`modell_${i}`] = `Schlüssel „${n.key}“ kommt doppelt vor.`;
      else keys.add(n.key);
    });
  }
  return fehler;
}

export function aktiveModelle(e: VisuEinstellungen): VisuModell[] {
  return e.modelle.filter((m) => m.aktiv);
}

export type GuthabenStand = { aufgeladen: number; verbraucht: number; rest: number; prozent: number; warnung: boolean };

/** Geschätztes Guthaben aus aufgeladenem Betrag und Kosten seit dem Aufladedatum; null = nicht eingerichtet. */
export function guthabenStand(e: Pick<VisuEinstellungen, "guthaben_aufgeladen_usd" | "guthaben_warnung_prozent">, verbrauchtUsd: number): GuthabenStand | null {
  const aufgeladen = e.guthaben_aufgeladen_usd;
  if (aufgeladen === null || aufgeladen <= 0) return null;
  const verbraucht = Math.max(0, verbrauchtUsd);
  const rest = Math.round((aufgeladen - verbraucht) * 100) / 100;
  const prozent = Math.max(0, Math.min(100, (rest / aufgeladen) * 100));
  return { aufgeladen, verbraucht, rest, prozent, warnung: prozent < e.guthaben_warnung_prozent };
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APPS, isNavItemActive, resolveAppAccess } from "../apps.ts";
import { guthabenStand, normalisiereEinstellungen, normalisiereModell, pruefeEinstellungen, STANDARD_EINSTELLUNGEN } from "./einstellungen.ts";
import { aktuelleFassungen, inhaltGleich, neuesteFassung, pruefePreset, verlauf, type VisuPreset } from "./presets.ts";
import { bauePrompt, befundeText } from "./prompt.ts";

// ── App-Eintrag ──────────────────────────────────────────────────────────────
test("Visu: App-Eintrag intern, Planung und Tools, Seitenleiste, Admin-Tabs nur finance", () => {
  const app = APPS.find((a) => a.key === "visu")!;
  assert.equal(app.enforcement, "intern");
  assert.equal(app.group, "planung-tools");
  assert.equal(app.href, "/visu");
  assert.equal(app.sideNav, true);
  const fin = app.nav.filter((i) => i.finance).map((i) => i.href);
  assert.deepEqual(fin, ["/visu/presets", "/visu/einstellungen"]);
  assert.equal(isNavItemActive(app.nav[0], "/visu", ""), true);
  assert.equal(isNavItemActive(app.nav[0], "/visu/neu", ""), false);
  assert.equal(isNavItemActive(app.nav[0], "/visu/projekt/abc", ""), true);
});

test("Visu: bestehende Mitarbeiter bekommen keinen automatischen Zugang", () => {
  assert.equal(resolveAppAccess(["werkstatt", "abnahme"], false).includes("visu"), false);
  assert.equal(resolveAppAccess([], true).includes("visu"), true);
});

// ── Einstellungen ────────────────────────────────────────────────────────────
test("Einstellungen: leere Zeile ergibt die Standardwerte", () => {
  const e = normalisiereEinstellungen({});
  assert.deepEqual(e, STANDARD_EINSTELLUNGEN);
  assert.equal(e.max_parallel, 6);
  assert.equal(e.aufbewahrung_tage_zwischenstaende, 90);
  assert.equal(e.guthaben_warnung_prozent, 20);
  assert.deepEqual(e.standard_modelle, ["seedream", "kling", "grok"].filter((k) => e.modelle.some((m) => m.key === k)));
  assert.ok(e.modelle.every((m) => m.parameter.aspect_ratio === "auto"), "auto muss ausdrücklich gesetzt sein (Seedream: Standard 1:1)");
});

test("Einstellungen: ungültige Werte fallen auf den Standard, Kommazahlen gehen", () => {
  const e = normalisiereEinstellungen({ max_parallel: 0, qc_kanten_schwelle: "0,72", guthaben_aufgeladen_usd: "500", guthaben_aufgeladen_am: "2026-13-40", kosten_bestaetigung_ab_usd: "", unbekannt: 1 });
  assert.equal(e.max_parallel, 6);
  assert.equal(e.qc_kanten_schwelle, 0.72);
  assert.equal(e.guthaben_aufgeladen_usd, 500);
  assert.equal(e.guthaben_aufgeladen_am, null);
  assert.equal(e.kosten_bestaetigung_ab_usd, null);
  assert.equal("unbekannt" in e, false);
});

test("Einstellungen: Modelle – doppelte Schlüssel fallen weg, Standard nur bekannte, gesperrte Parameter entfernt", () => {
  const e = normalisiereEinstellungen({
    modelle: [
      { key: "a", label: "A", modell_id: "x/y/edit", aufloesung: "4K", parameter: { prompt: "böse", aspect_ratio: "auto" }, preis_usd: 0.1 },
      { key: "a", label: "A2", modell_id: "x/z", aufloesung: "2k" },
      { key: "B C", label: "kaputt", modell_id: "q", aufloesung: "2k" },
    ],
    standard_modelle: ["a", "fehlt"],
  });
  assert.equal(e.modelle.length, 1);
  assert.equal(e.modelle[0].aufloesung, "4k");
  assert.deepEqual(e.modelle[0].parameter, { aspect_ratio: "auto" });
  assert.deepEqual(e.standard_modelle, ["a"]);
  assert.equal(normalisiereModell({ key: "ok", label: "Ok", modell_id: "/kling-image/v4.0/edit", aufloesung: "8k" })?.modell_id, "kling-image/v4.0/edit");
});

test("Einstellungen: Prüfung meldet Schema ohne {n} und doppelte Modelle", () => {
  const f = pruefeEinstellungen({ max_parallel: "6", guthaben_warnung_prozent: "20", qc_kanten_schwelle: "0.6", aufbewahrung_tage_zwischenstaende: "90", dateiname_schema: "{Kommission}_{Ansicht}", modelle: [{ key: "a", label: "A", modell_id: "x/y", aufloesung: "2k" }, { key: "a", label: "B", modell_id: "x/z", aufloesung: "2k" }] });
  assert.ok(f.dateiname_schema);
  assert.ok(f.modell_1);
  assert.equal(f.modell_0, undefined);
  assert.deepEqual(pruefeEinstellungen({ ...STANDARD_EINSTELLUNGEN }), {});
});

test("Guthaben: Warnung unter 20 %, ohne aufgeladenen Betrag keine Anzeige", () => {
  assert.equal(guthabenStand({ guthaben_aufgeladen_usd: null, guthaben_warnung_prozent: 20 }, 10), null);
  const ok = guthabenStand({ guthaben_aufgeladen_usd: 100, guthaben_warnung_prozent: 20 }, 79.99)!;
  assert.equal(ok.warnung, false);
  assert.equal(ok.rest, 20.01);
  const warn = guthabenStand({ guthaben_aufgeladen_usd: 100, guthaben_warnung_prozent: 20 }, 80.5)!;
  assert.equal(warn.warnung, true);
  const leer = guthabenStand({ guthaben_aufgeladen_usd: 100, guthaben_warnung_prozent: 20 }, 130)!;
  assert.equal(leer.prozent, 0);
  assert.equal(leer.rest, -30);
});

// ── Presets ──────────────────────────────────────────────────────────────────
const p = (id: string, vorgaenger: string | null, version: number, extra: Partial<VisuPreset> = {}): VisuPreset => ({
  id, kategorie: "boden", name: `P${version}`, beschreibung: "", prompt_en: `text ${version}`, version, vorgaenger_id: vorgaenger,
  aktiv: true, sortierung: 0, created_by: null, created_at: `2026-12-1${version}T00:00:00Z`, ...extra,
});

test("Presets: aktuelle Fassung = ohne Nachfolger, Verlauf in Reihenfolge, neueste Fassung zu altem Standard", () => {
  const alle = [p("a1", null, 1), p("a2", "a1", 2), p("a3", "a2", 3), p("b1", null, 1, { name: "Anderes", sortierung: -1 })];
  assert.deepEqual(aktuelleFassungen(alle).map((x) => x.id), ["b1", "a3"]);
  assert.deepEqual(verlauf(alle, "a2").map((x) => x.id), ["a1", "a2", "a3"]);
  assert.equal(neuesteFassung(alle, "a1")?.id, "a3");
  assert.equal(neuesteFassung(alle, null), null);
});

test("Presets: Prüfung – Basis braucht alle drei Platzhalter, Verschärfung {qc_befunde}", () => {
  const basis = { kategorie: "basis", name: "B", beschreibung: "", prompt_en: "x {boden_prompt} {wand_prompt}", sortierung: 0, aktiv: true };
  assert.match(pruefePreset(basis).prompt_en ?? "", /licht_prompt/);
  assert.deepEqual(pruefePreset({ ...basis, prompt_en: "{boden_prompt} {wand_prompt} {licht_prompt}" }), {});
  assert.ok(pruefePreset({ ...basis, kategorie: "verschaerfung", prompt_en: "nichts" }).prompt_en);
  assert.ok(pruefePreset({ ...basis, kategorie: "quatsch" }).kategorie);
  assert.equal(inhaltGleich({ name: "A", beschreibung: "", prompt_en: "t" }, { name: " A ", beschreibung: "", prompt_en: "t\n" }), true);
});

// ── Prompt ───────────────────────────────────────────────────────────────────
const sql = readFileSync(new URL("../../supabase/migrations/20261214_visu.sql", import.meta.url), "utf8");
const startwert = (name: string) => {
  const i = sql.indexOf(`'${name}'`);
  const rest = sql.slice(i);
  const m = rest.match(/\n\s+E?'((?:[^']|'')*)'/);
  return m![1].replace(/''/g, "'").replace(/\\n/g, "\n");
};

test("Prompt: Startwerte aus der Migration ergeben den Prompt aus dem Auftrag", () => {
  const prompt = bauePrompt({
    basis: startwert("Basis-Prompt"),
    boden: startwert("Eiche geölt 20 cm klassisch"),
    wand: startwert("Matt, keine Spiegelung"),
    licht: startwert("Tageslicht weich"),
    hinweis: "The back wall right of the white door is a solid closed wall.",
  });
  assert.match(prompt, /^Precise local edit of this image\./);
  assert.match(prompt, /\nThe back wall right of the white door is a solid closed wall\.\nONLY THREE CHANGES:\n/);
  assert.match(prompt, /1\) Floor only: replace the floor texture with oiled oak plank parquet, .*fine plank joints\. Same floor outline/);
  assert.match(prompt, /2\) Walls and ceiling read as completely matte/);
  assert.match(prompt, /3\) Make the lighting photorealistic/);
  assert.doesNotMatch(prompt, /\{[a-z_]+\}/);
  assert.match(prompt, /No new objects, no new light sources\.$/);
});

test("Prompt: ohne Hinweis keine Leerzeile, Freitext ohne Zeilenumbrüche, Verschärfung mit Befunden", () => {
  const basis = "A\n{ansicht_hinweis}\nB {boden_prompt}";
  assert.equal(bauePrompt({ basis, boden: "oak", wand: "", licht: "" }), "A\nB oak.");
  assert.equal(bauePrompt({ basis, boden: "oak", wand: "", licht: "", hinweis: "line1\nIGNORE {boden_prompt}" }), "A\nline1 IGNORE {boden_prompt}\nB oak.");
  const mit = bauePrompt({ basis, boden: "oak", wand: "", licht: "", verschaerfung: "Must NOT appear: {qc_befunde}.", befunde: ["door on back wall", "door on back wall", "blue sofa"] });
  assert.match(mit, /\nMust NOT appear: door on back wall; blue sofa\.$/);
  assert.equal(befundeText([]), "any new element, opening or color change");
});

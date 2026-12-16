import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { APPS, type AppKey } from "../apps.ts";
import { BEREICHE, MAX_PUNKTE_JE_SPALTE, folienDesBereichs, thema } from "./bereiche.ts";
import { PHILOSOPHIE_FOLIEN, SPIRIT_FOLIE } from "./firma.ts";
import { BESTAETIGUNG_FOLIE, GRUNDREGELN_FOLIEN, QUALITAET_FOLIEN, REGELN_NEUERUNGEN, REGELN_VERSION } from "./regeln.ts";
import { ABSCHLUSS_FOLIE, APP_FOLIEN, GRUNDLAGEN_FOLIEN } from "./schlutte.ts";
import { BEREICH_KEYS, type OnboardingFolie } from "./typen.ts";

const leer = (s: string) => s.trim().length === 0;

function pruefeFolie(f: OnboardingFolie, wo: string) {
  switch (f.art) {
    case "dos-donts":
      assert.ok(!leer(f.titel) && !leer(f.eyebrow), `${wo}: Titel/Eyebrow leer`);
      assert.ok(f.dos.length + f.donts.length > 0, `${wo}: beide Spalten leer`);
      assert.ok(f.dos.length <= MAX_PUNKTE_JE_SPALTE, `${wo}: zu viele Do's (${f.dos.length})`);
      assert.ok(f.donts.length <= MAX_PUNKTE_JE_SPALTE, `${wo}: zu viele Don'ts (${f.donts.length})`);
      for (const p of [...f.dos, ...f.donts]) assert.ok(!leer(p), `${wo}: leerer Punkt`);
      assert.equal(new Set(f.dos).size, f.dos.length, `${wo}: doppelte Do's (React-Keys)`);
      assert.equal(new Set(f.donts).size, f.donts.length, `${wo}: doppelte Don'ts (React-Keys)`);
      break;
    case "spirit":
      assert.ok(!leer(f.titel) && f.werte.length > 0 && f.werte.every((w) => !leer(w)), `${wo}: Intro unvollständig`);
      break;
    case "philosophie":
      assert.ok(!leer(f.titel) && !leer(f.lead) && !leer(f.kurz), `${wo}: Philosophie unvollständig`);
      break;
    case "bestaetigung":
      assert.ok(!leer(f.checkbox) && !leer(f.button) && !leer(f.hinweis), `${wo}: Bestätigung unvollständig`);
      break;
    case "abschluss":
      assert.ok(!leer(f.titel) && !leer(f.button), `${wo}: Abschluss unvollständig`);
      break;
    case "titel":
      assert.ok(!leer(f.titel) && !leer(f.lead), `${wo}: Titel/Lead leer`);
      break;
    case "bild":
      assert.ok(f.bild.src.startsWith("/onboarding/"), `${wo}: Bild nicht unter /onboarding/`);
      assert.ok(existsSync(join(process.cwd(), "public", f.bild.src)), `${wo}: Bild fehlt (${f.bild.src})`);
      assert.ok(!leer(f.bild.alt), `${wo}: Alt-Text fehlt`);
    // fallthrough: auch Punkte prüfen
    case "karten":
    case "zeilen":
    case "schritte": {
      assert.ok(!leer(f.titel), `${wo}: Titel leer`);
      assert.ok(f.punkte.length > 0 && f.punkte.length <= MAX_PUNKTE_JE_SPALTE, `${wo}: 1–6 Punkte erwartet`);
      for (const p of f.punkte) assert.ok(!leer(p.titel) && !leer(p.text), `${wo}: leerer Punkt`);
      const titel = f.punkte.map((p) => p.titel);
      assert.equal(new Set(titel).size, titel.length, `${wo}: doppelte Punkt-Titel (React-Keys)`);
      break;
    }
  }
}

test("Kapitel 1: jede Folie gültig", () => {
  const alle = [SPIRIT_FOLIE, ...PHILOSOPHIE_FOLIEN, ...GRUNDREGELN_FOLIEN, ...QUALITAET_FOLIEN, BESTAETIGUNG_FOLIE];
  alle.forEach((f, i) => pruefeFolie(f, `Kapitel 1, Folie ${i + 1}`));
  assert.equal(PHILOSOPHIE_FOLIEN.length, 4);
  assert.equal(new Set(PHILOSOPHIE_FOLIEN.map((f) => f.motiv)).size, 4, "jedes Motiv genau einmal");
  assert.match(BESTAETIGUNG_FOLIE.hinweis, /Sicherheits- und Maschineneinweisungen/);
});

test("Kapitel 2: jeder Bereich hat Folien, alle gültig", () => {
  for (const b of BEREICH_KEYS) {
    const folien = folienDesBereichs(b);
    assert.ok(folien.length > 0, `${b} hat keine Folien`);
    folien.forEach((f, i) => pruefeFolie(f, `${b}, Folie ${i + 1}`));
    for (const t of BEREICHE[b].themen) assert.ok(t.folien.length > 0, `${b}/${t.titel} leer`);
  }
});

test("Kapitel 3: Grundlagen und App-Folien gültig, nur existierende live-Apps", () => {
  [...GRUNDLAGEN_FOLIEN, ABSCHLUSS_FOLIE].forEach((f, i) => pruefeFolie(f, `Grundlagen ${i + 1}`));
  const bekannt = new Map(APPS.map((a) => [a.key, a]));
  for (const [key, folien] of Object.entries(APP_FOLIEN) as [AppKey, OnboardingFolie[]][]) {
    const app = bekannt.get(key);
    assert.ok(app, `APP_FOLIEN: unbekannter AppKey ${key}`);
    assert.ok(app.live, `APP_FOLIEN: ${key} ist nicht live`);
    assert.ok(folien.length >= 1 && folien.length <= 3, `${key}: 1–3 Folien erwartet`);
    folien.forEach((f, i) => pruefeFolie(f, `${key}, Folie ${i + 1}`));
  }
});

test("Leitlinien aus dem Auftrag: 1.500 € statt 3.500 €, keine Personennamen", () => {
  const text = JSON.stringify([GRUNDREGELN_FOLIEN, QUALITAET_FOLIEN, BEREICH_KEYS.map(folienDesBereichs)]);
  assert.ok(!text.includes("3500") && !text.includes("3.500"), "3.500 € darf nicht vorkommen");
  assert.ok(text.includes("1.500 €"));
  for (const name of ["Kay", "Johannes", "Ingo", "Rebecca", "Nic", "Noah", "Tobias"]) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(text), `Personenname auf Folie: ${name}`);
  }
});

test("thema() verteilt lange Listen auf Folien mit max. 6 je Spalte", () => {
  const dos = Array.from({ length: 13 }, (_, i) => `Do ${i}`);
  const folien = thema("Test", "Thema", dos, ["Dont"], "Hinweis");
  assert.equal(folien.length, 3);
  assert.deepEqual(folien.map((f) => f.dos.length), [6, 6, 1]);
  assert.deepEqual(folien.map((f) => f.donts.length), [1, 0, 0]);
  assert.equal(folien[0].eyebrow, "Test · 1 von 3");
  assert.equal(folien[0].untertitel, "Hinweis");
  assert.equal(folien[1].untertitel, undefined);
  assert.equal(thema("Test", "Kurz", ["a"], []).length, 1);
});

test("Regel-Version und Neuerungen sind konsistent", () => {
  assert.match(REGELN_VERSION, /^\d{4}-\d{2}(-\d+)?$/);
  for (const n of REGELN_NEUERUNGEN) {
    assert.ok(n.version <= REGELN_VERSION, `Neuerung ${n.version} neuer als REGELN_VERSION`);
    assert.ok(n.punkte.length > 0 && n.punkte.every((p) => !leer(p)));
  }
});

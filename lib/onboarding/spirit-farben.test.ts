import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SPIRIT_FARBEN, SPIRIT_ZEITEN, anzahlSchwaden, nebelDichte, nebelVerlauf } from "./spirit-farben.ts";

const hex = (rgb: readonly number[]) => "#" + rgb.map((n) => n.toString(16).padStart(2, "0").toUpperCase()).join("");

test("Intro-Farben entsprechen den Tokens in tokens.css", () => {
  const css = readFileSync(join(process.cwd(), "styles/tokens.css"), "utf8");
  const token = (name: string) => css.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]?.toUpperCase();
  assert.equal(hex(SPIRIT_FARBEN.salbei), token("--gd-sage"));
  assert.equal(hex(SPIRIT_FARBEN.salbeiTief), token("--gd-sage-deep"));
  assert.equal(hex(SPIRIT_FARBEN.messing), token("--gd-brass-light"));
  assert.equal(hex(SPIRIT_FARBEN.sand), token("--gd-brass-soft"));
  assert.equal(hex(SPIRIT_FARBEN.bone), token("--gd-bone"));
});

test("Nebelschwaden werden je Gerät begrenzt", () => {
  assert.ok(anzahlSchwaden(375, 4) < anzahlSchwaden(375, 8));
  assert.ok(anzahlSchwaden(375, 8) < anzahlSchwaden(1280, 8));
  assert.ok(anzahlSchwaden(1280, 8) <= 60);
});

test("Schrift kommt aus dem Nebel: erst unsichtbar und verwirbelt, am Ende scharf", () => {
  const vorher = nebelVerlauf(0);
  assert.equal(vorher.deckkraft, 0);
  assert.ok(vorher.verzerrung > 100 && vorher.unschaerfe > 10);
  const mitte = nebelVerlauf((SPIRIT_ZEITEN.titelAb + SPIRIT_ZEITEN.titel) / 2);
  assert.ok(mitte.deckkraft > 0 && mitte.verzerrung < vorher.verzerrung && mitte.verzerrung > 0);
  const fertig = nebelVerlauf(SPIRIT_ZEITEN.titel);
  assert.deepEqual(fertig, { verzerrung: 0, unschaerfe: 0, deckkraft: 1 });
});

test("Nebel zieht auf und lichtet sich auf einen leisen Rest", () => {
  assert.equal(nebelDichte(0), 0);
  assert.equal(nebelDichte(SPIRIT_ZEITEN.nebelDicht), 1);
  // nur Aufbau: danach ist der Nebel ganz weg
  assert.equal(nebelDichte(SPIRIT_ZEITEN.nebelLichten + 3), 0);
  assert.equal(nebelDichte(SPIRIT_ZEITEN.ende + 5), 0);
});

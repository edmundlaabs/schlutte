import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SPIRIT_FARBEN, duenneAus, maxPartikel } from "./spirit-farben.ts";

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

test("Partikel werden je Gerät begrenzt und gleichmäßig ausgedünnt", () => {
  assert.ok(maxPartikel(375, 4) < maxPartikel(375, 8));
  assert.ok(maxPartikel(375, 8) < maxPartikel(1280, 8));
  const pts = Array.from({ length: 5000 }, (_, i) => i);
  const d = duenneAus(pts, 1000);
  assert.equal(d.length, 1000);
  assert.equal(d[0], 0);
  assert.ok(d.every((v, i) => i === 0 || v > d[i - 1]));
  assert.equal(duenneAus([1, 2, 3], 10).length, 3);
});

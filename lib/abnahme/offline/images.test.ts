import test from "node:test";
import assert from "node:assert/strict";
import { variantenGroessen } from "./images.ts";

test("variantenGroessen: 12-MP-Kamerabild", () => {
  const g = variantenGroessen(4032, 3024);
  assert.deepEqual(g.pdf, { breite: 1600, hoehe: 1200 });
  assert.deepEqual(g.thumb, { breite: 600, hoehe: 450 });
  assert.deepEqual(g.original, { breite: 4032, hoehe: 3024 });
});

test("variantenGroessen: Hochformat, kleines Bild wird nie vergrößert", () => {
  assert.deepEqual(variantenGroessen(1080, 1920).pdf, { breite: 900, hoehe: 1600 });
  const klein = variantenGroessen(400, 300);
  assert.deepEqual(klein.pdf, { breite: 400, hoehe: 300 });
  assert.deepEqual(klein.thumb, { breite: 400, hoehe: 300 });
});

test("variantenGroessen: Original bleibt unter der iOS-Canvas-Grenze", () => {
  const g = variantenGroessen(6000, 4000);
  assert.ok(g.original.breite * g.original.hoehe <= 16_000_000);
});

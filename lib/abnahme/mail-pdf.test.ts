import test from "node:test";
import assert from "node:assert/strict";
import { MAIL_STUFEN, waehleMailStufe, zielGroesse } from "./mail-pdf.ts";

test("zielGroesse begrenzt die längste Kante und vergrößert nie", () => {
  assert.deepEqual(zielGroesse(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(zielGroesse(3000, 4000, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(zielGroesse(800, 600, 1600), { w: 800, h: 600 });
});

test("waehleMailStufe nimmt die erste passende Stufe", async () => {
  const r = await waehleMailStufe(async (s) => ({ size: s.kante * 10000 }), 12_000_000);
  assert.equal(r.stufe.kante, 1200);
  assert.equal(r.passt, true);
});

test("waehleMailStufe meldet passt=false, wenn nichts reicht", async () => {
  const r = await waehleMailStufe(async () => ({ size: 99_000_000 }));
  assert.equal(r.passt, false);
  assert.equal(r.stufe, MAIL_STUFEN[MAIL_STUFEN.length - 1]);
});

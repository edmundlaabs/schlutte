import { test } from "node:test";
import assert from "node:assert/strict";
import { hashFuer, nachbarView, viewAusHash, wischRichtung } from "./ansicht.ts";

const raeume = [{ id: "aaaa-1" }, { id: "bbbb-2" }, { id: "cccc-3" }];

test("Hash-Auflösung: Raum-ID, alter Index, unbekannt → Übersicht", () => {
  assert.deepEqual(viewAusHash("#raum-bbbb-2", raeume), { art: "raum", raumId: "bbbb-2" });
  assert.deepEqual(viewAusHash("#raum-2", raeume), { art: "raum", raumId: "cccc-3" });
  assert.deepEqual(viewAusHash("#raum-7", raeume), { art: "uebersicht" });
  assert.deepEqual(viewAusHash("#raum-gibtsnicht", raeume), { art: "uebersicht" });
  assert.deepEqual(viewAusHash("#abschluss", raeume), { art: "abschluss" });
  assert.deepEqual(viewAusHash("", raeume), { art: "uebersicht" });
  assert.deepEqual(viewAusHash("#offen", raeume), { art: "offen" });
  assert.equal(hashFuer({ art: "offen" }), "#offen");
  assert.deepEqual(viewAusHash("#wuensche", raeume), { art: "wuensche" });
  assert.equal(hashFuer({ art: "wuensche" }), "#wuensche");
});

test("Dieselbe ID zeigt auch nach Umsortieren auf denselben Raum", () => {
  const h = hashFuer({ art: "raum", raumId: "bbbb-2" });
  const umsortiert = [raeume[2], raeume[1], raeume[0]];
  assert.deepEqual(viewAusHash(h, umsortiert), { art: "raum", raumId: "bbbb-2" });
});

test("Nachbar in angezeigter Reihenfolge", () => {
  assert.deepEqual(nachbarView(raeume, "aaaa-1", -1), { art: "uebersicht" });
  assert.deepEqual(nachbarView(raeume, "aaaa-1", 1), { art: "raum", raumId: "bbbb-2" });
  assert.deepEqual(nachbarView(raeume, "cccc-3", 1), { art: "abschluss" });
  assert.deepEqual(nachbarView(raeume, "weg", 1), { art: "uebersicht" });
});

test("Wischen: nur klar horizontal und weit genug", () => {
  assert.equal(wischRichtung(-120, 10), 1);
  assert.equal(wischRichtung(120, 10), -1);
  assert.equal(wischRichtung(50, 0), 0);
  assert.equal(wischRichtung(120, 100), 0);
});

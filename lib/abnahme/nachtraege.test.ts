import test from "node:test";
import assert from "node:assert/strict";
import { parseStunden, summeJeMitarbeiter, summeStunden, wunschFuerUebernahme, zeitenZu, type NachtragZeit } from "./nachtraege.ts";

const z = (wunschId: string, name: string, stunden: number): NachtragZeit => ({ id: `${wunschId}${name}${stunden}`, wunschId, employeeId: null, employeeName: name, stunden, datum: null, notiz: "" });

test("parseStunden: Komma, Viertelstunden, ungültig", () => {
  assert.equal(parseStunden("1,5"), 1.5);
  assert.equal(parseStunden("0.3"), 0.25);
  assert.equal(parseStunden("-1"), null);
  assert.equal(parseStunden("abc"), null);
  assert.equal(parseStunden("1000"), null);
});

test("Summen gesamt, je Mitarbeiter und je Nachtrag", () => {
  const l = [z("a", "Pit", 2), z("a", "Tobi", 1.5), z("b", "Pit", 0.5)];
  assert.equal(summeStunden(l), 4);
  assert.deepEqual(summeJeMitarbeiter(l), [{ name: "Pit", stunden: 2.5 }, { name: "Tobi", stunden: 1.5 }]);
  assert.equal(zeitenZu(l, "a").length, 2);
});

test("wunschFuerUebernahme fügt Raum und Position zusammen", () => {
  assert.deepEqual(wunschFuerUebernahme({ text: "Regal", position: "links" }, "Küche"), { text: "Regal", position: "Küche · links" });
  assert.deepEqual(wunschFuerUebernahme({ text: "Regal", position: "" }, null), { text: "Regal", position: "" });
});

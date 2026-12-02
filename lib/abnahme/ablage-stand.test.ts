import test from "node:test";
import assert from "node:assert/strict";
import { aktualisiertMeldung, anzahlNeu, darfAutoAktualisieren, serverNeuer } from "./ablage-stand.ts";

test("anzahlNeu zählt nur Hinzugekommene", () => {
  assert.equal(anzahlNeu(["a", "b"], ["b", "c", "d"]), 2);
  assert.equal(anzahlNeu(["a", "b"], ["a"]), 0);
  assert.equal(anzahlNeu(null, ["a"]), 0);
  assert.equal(anzahlNeu(["a"], null), 0);
});

test("Meldungstexte", () => {
  assert.equal(aktualisiertMeldung(0), "Keine neuen Protokolle");
  assert.equal(aktualisiertMeldung(1), "Aktualisiert – 1 neues Protokoll");
  assert.equal(aktualisiertMeldung(3), "Aktualisiert – 3 neue Protokolle");
});

test("Auto-Aktualisierung höchstens einmal pro Minute", () => {
  assert.equal(darfAutoAktualisieren(1000, null), true);
  assert.equal(darfAutoAktualisieren(50_000, 0), false);
  assert.equal(darfAutoAktualisieren(60_000, 0), true);
});

test("serverNeuer vergleicht Revisionen", () => {
  assert.equal(serverNeuer(5, 4), true);
  assert.equal(serverNeuer(4, 4), false);
  assert.equal(serverNeuer(undefined, 4), false);
});

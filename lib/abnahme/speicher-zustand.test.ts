import { test } from "node:test";
import assert from "node:assert/strict";
import { hatUngespeichertes, speicherZustand } from "./speicher-zustand.ts";

test("Speichern-Knopf: Zustände und Texte", () => {
  assert.deepEqual(speicherZustand({ laufend: 0, fehlgeschlagen: 0, erneutFehlgeschlagen: false }), { art: "ruhig", text: "Alles gespeichert", klickbar: false });
  assert.equal(speicherZustand({ laufend: 2, fehlgeschlagen: 1, erneutFehlgeschlagen: false }).text, "Speichert …");
  assert.equal(speicherZustand({ laufend: 0, fehlgeschlagen: 1, erneutFehlgeschlagen: false }).text, "1 Änderung nicht gespeichert – Speichern");
  assert.equal(speicherZustand({ laufend: 0, fehlgeschlagen: 3, erneutFehlgeschlagen: false }).text, "3 Änderungen nicht gespeichert – Speichern");
  assert.deepEqual(speicherZustand({ laufend: 0, fehlgeschlagen: 3, erneutFehlgeschlagen: true }), { art: "fehler", text: "Fehler – erneut versuchen", klickbar: true });
  assert.equal(hatUngespeichertes({ laufend: 1, fehlgeschlagen: 0, erneutFehlgeschlagen: false }), true);
  assert.equal(hatUngespeichertes({ laufend: 0, fehlgeschlagen: 0, erneutFehlgeschlagen: true }), false);
});

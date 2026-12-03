import { test } from "node:test";
import assert from "node:assert/strict";
import { mitarbeiterHinweise, setzeName, teileName } from "./mitarbeiter-name.ts";

test("teileName: am letzten Leerzeichen, ohne Nachname leer", () => {
  assert.deepEqual(teileName("Anna Maria Muster"), { vorname: "Anna Maria", nachname: "Muster" });
  assert.deepEqual(teileName("  Tobi  "), { vorname: "Tobi", nachname: "" });
  assert.deepEqual(teileName(null), { vorname: "", nachname: "" });
});

test("setzeName: getrimmt und zusammengefasst", () => {
  assert.equal(setzeName(" Anna  Maria ", " Muster "), "Anna Maria Muster");
  assert.equal(setzeName("Tobi", ""), "Tobi");
});

test("mitarbeiterHinweise: nur aktive, technische Login-Adresse zählt als fehlend", () => {
  assert.deepEqual(mitarbeiterHinweise({ name: "Janne", email: "", is_active: true }), ["Nachname fehlt", "E-Mail fehlt"]);
  assert.deepEqual(mitarbeiterHinweise({ name: "Max Muster", email: "m@x.de", is_active: true }), []);
  assert.deepEqual(mitarbeiterHinweise({ name: "Tobi", email: "t@x.de", is_active: true }), ["Nachname fehlt"]);
  assert.deepEqual(mitarbeiterHinweise({ name: "Max", email: "x", is_active: false }), []);
  assert.deepEqual(mitarbeiterHinweise({ name: "Max Muster", email: "login@intern", is_active: true }, true), ["E-Mail fehlt"]);
});

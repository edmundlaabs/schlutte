import { test } from "node:test";
import assert from "node:assert/strict";
import { dbFehler, pruefeTreffer, suchtext } from "./db-ergebnis.ts";

test("Gesperrter Zugriff wird als fehlende Freischaltung gemeldet", () => {
  assert.match(dbFehler({ code: "42501", message: "permission denied" }, "Speichern").message, /Freischaltung/);
  assert.match(dbFehler({ message: "new row violates row-level security policy" }, "Speichern").message, /Freischaltung/);
  assert.equal(dbFehler({ code: "08006", message: "weg" }, "Laden").message, "Laden. (weg)");
});

test("0 betroffene Zeilen gelten nicht als Erfolg", () => {
  assert.throws(() => pruefeTreffer([], "Löschen"), /nicht gefunden/);
  assert.throws(() => pruefeTreffer(null, "Löschen"), /nicht gefunden/);
  assert.doesNotThrow(() => pruefeTreffer([{ id: 1 }], "Löschen"));
});

test("Suchtext ohne Filterzeichen", () => {
  assert.equal(suchtext(" Muster, Küche (EG) "), "Muster Küche EG");
  assert.equal(suchtext("%,()"), "");
});

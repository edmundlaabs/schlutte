import test from "node:test";
import assert from "node:assert/strict";
import { aendereWunsch, fuegeWunschHinzu, kundenwuenscheVon, loescheWunsch } from "./kundenwunsch.ts";
import { fortschritt, relevantePositionen } from "./logic.ts";
import type { ProtokollDoc } from "./types.ts";

const doc = (): ProtokollDoc => ({
  id: "d", commissionId: null, kommissionNr: "1", kunde: "K", projekt: "", titel: "", ort: "O", sprache: "de", status: "in_arbeit",
  quelle: "manuell", version: 1, parentId: null, mitarbeiterId: null, mitarbeiterName: "", teilnehmer: [], kundeEmail: "", kopieEmail: "",
  bemerkung: "", beginnAt: null, abgeschlossenAt: null, originalPath: null, pdfPath: null, rev: 0,
  raeume: [{ id: "r1", sort: 0, name: "Küche", etage: "", materialText: "", bemerkung: "" }],
  positionen: [], maengel: [], fotos: [], unterschriften: [],
});

test("Altdaten ohne Kundenwünsche lesen sich als leer", () => {
  assert.deepEqual(kundenwuenscheVon(doc()), []);
});

test("Hinzufügen: Beschreibung Pflicht, Raum/Position/Foto optional", () => {
  assert.throws(() => fuegeWunschHinzu(doc(), { text: "  ", raumId: null, position: "" }));
  assert.throws(() => fuegeWunschHinzu(doc(), { text: "x", raumId: "nix", position: "" }));
  let d = fuegeWunschHinzu(doc(), { text: " Andere Schubladeneinsätze ", raumId: "r1", position: "Unterschrank" }, "w1");
  d = fuegeWunschHinzu(d, { text: "Zweiter", raumId: null, position: "", foto: { id: "f1", path: null, breite: 10, hoehe: 10, aufgenommenAt: "" } }, "w2");
  assert.deepEqual(kundenwuenscheVon(d).map((w) => [w.id, w.sort, w.text]), [["w1", 0, "Andere Schubladeneinsätze"], ["w2", 1, "Zweiter"]]);
});

test("Kundenwünsche zählen nicht in die Mängelstatistik", () => {
  const d = fuegeWunschHinzu(doc(), { text: "Wunsch", raumId: null, position: "" });
  assert.equal(d.maengel.length, 0);
  assert.deepEqual(fortschritt(relevantePositionen(d)), { gesamt: 0, offen: 0, io: 0, mangel: 0, fehlt: 0, nichtPruefbar: 0 });
});

test("Ändern und Löschen: Foto-ID wird zum Aufräumen geliefert, Reihenfolge neu nummeriert", () => {
  let d = fuegeWunschHinzu(doc(), { text: "a", raumId: null, position: "", foto: { id: "f1", path: null, breite: 1, hoehe: 1, aufgenommenAt: "" } }, "w1");
  d = fuegeWunschHinzu(d, { text: "b", raumId: null, position: "" }, "w2");
  const a = aendereWunsch(d, "w1", { text: "a2", raumId: null, position: "", foto: null });
  assert.equal(a.entferntesFoto, "f1");
  assert.equal(a.doc.kundenwuensche![0].foto, null);
  const l = loescheWunsch(d, "w1");
  assert.equal(l.entferntesFoto, "f1");
  assert.deepEqual(l.doc.kundenwuensche!.map((w) => [w.id, w.sort]), [["w2", 0]]);
  assert.throws(() => loescheWunsch(d, "nix"));
});

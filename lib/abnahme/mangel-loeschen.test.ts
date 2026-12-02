import test from "node:test";
import assert from "node:assert/strict";
import { fortschritt, loescheMangel, offenePunkte, relevantePositionen, setzeMangel } from "./logic.ts";
import type { ProtokollDoc, Position } from "./types.ts";

const pos = (id: string, status: Position["status"], punkte: Position["pruefpunkte"] = []): Position => ({
  id, raumId: "r1", sort: Number(id.slice(1)), nr: id, menge: "1", einheit: "Stk", artikel: "x", titel: `Pos ${id}`, langtext: "",
  relevant: true, vorlageId: null, status, bemerkung: "", pruefpunkte: punkte,
});
const doc = (): ProtokollDoc => ({
  id: "d", commissionId: null, kommissionNr: "123456", kunde: "K", projekt: "", titel: "", ort: "O", sprache: "de", status: "in_arbeit",
  quelle: "manuell", version: 1, parentId: null, mitarbeiterId: null, mitarbeiterName: "", teilnehmer: [], kundeEmail: "", kopieEmail: "",
  bemerkung: "", beginnAt: null, abgeschlossenAt: null, originalPath: null, pdfPath: null, rev: 0,
  raeume: [{ id: "r1", sort: 0, name: "Küche", etage: "", materialText: "", bemerkung: "" }],
  positionen: [pos("p1", "offen"), pos("p2", "io"), pos("p3", "offen", [
    { id: "k1", sort: 0, textDe: "a", textEn: "a", status: "offen", bemerkung: "" },
    { id: "k2", sort: 1, textDe: "b", textEn: "b", status: "io", bemerkung: "" },
  ])],
  maengel: [], fotos: [{ id: "f0", mangelId: "fremd", path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }], unterschriften: [],
});

test("Mangel löschen: verschwindet aus den Daten, Zähler folgen, Status wieder offen, Fotos weg", () => {
  let d = setzeMangel(doc(), { positionId: "p1", pruefpunktId: null }, { text: "Kratzer", frist: "" });
  d = { ...d, fotos: [...d.fotos, { id: "f1", mangelId: d.maengel[0].id, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }] };
  assert.equal(fortschritt(relevantePositionen(d)).mangel, 1);
  const r = loescheMangel(d, d.maengel[0].id);
  assert.equal(r.doc.maengel.length, 0);
  assert.deepEqual(r.entfernteFotos, ["f1"]);
  assert.deepEqual(r.doc.fotos.map((f) => f.id), ["f0"]);
  const f = fortschritt(relevantePositionen(r.doc));
  assert.equal(f.mangel, 0);
  assert.equal(f.offen, 2);
});

test("Mangel an Prüfpunkt löschen setzt nur diesen Prüfpunkt zurück", () => {
  let d = setzeMangel(doc(), { positionId: "p3", pruefpunktId: "k2" }, { text: "x", frist: "" });
  assert.equal(d.positionen[2].status, "mangel");
  d = loescheMangel(d, d.maengel[0].id).doc;
  assert.equal(d.positionen[2].pruefpunkte[1].status, "offen");
  assert.equal(d.positionen[2].status, "offen");
});

test("Unbekannter Mangel wirft", () => {
  assert.throws(() => loescheMangel(doc(), "nix"));
});

test("offenePunkte: Positionen ohne Prüfpunkte und offene Prüfpunkte, geprüfte nicht", () => {
  const o = offenePunkte(doc());
  assert.deepEqual(o.map((x) => `${x.ref.positionId}/${x.ref.pruefpunktId}`), ["p1/null", "p3/k1"]);
});

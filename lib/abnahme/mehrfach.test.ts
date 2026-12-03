import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duplizierePosition, entfernePruefpunkt, findeMangel, fuegeObjektFotoHinzu, loescheMangel, maengelPositionen, maengelVon, objektFotosVon,
  positionStatus, setzeMangel, setzeStatus,
} from "./logic.ts";
import { docToRows, rowsToDoc } from "./mapping.ts";
import type { Position, ProtokollDoc } from "./types.ts";

const pos = (id: string, raumId: string, punkte: string[], nr = id): Position => ({
  id, raumId, sort: 0, nr, menge: "2", einheit: "Stk", artikel: "x", titel: `Pos ${id}`, langtext: "Lang", relevant: true, vorlageId: null,
  status: "offen", bemerkung: "Notiz", pruefpunkte: punkte.map((t, i) => ({ id: `${id}k${i}`, sort: i, textDe: t, textEn: `${t} EN`, status: "offen" as const, bemerkung: "" })),
});
const doc = (): ProtokollDoc => ({
  id: "d", commissionId: null, kommissionNr: "260081", kunde: "K", projekt: "", titel: "", ort: "Basel", sprache: "de", status: "in_arbeit",
  quelle: "manuell", version: 1, parentId: null, mitarbeiterId: null, mitarbeiterName: "M", teilnehmer: [], kundeEmail: "", kopieEmail: "", bemerkung: "",
  beginnAt: null, abgeschlossenAt: null, originalPath: null, pdfPath: null, rev: 0,
  raeume: [{ id: "r1", sort: 0, name: "Küche", etage: "", materialText: "", bemerkung: "" }],
  positionen: [pos("a", "r1", ["Optik", "Funktion"], "1"), pos("b", "r1", [], "N1")],
  maengel: [], fotos: [], objektFotos: [], unterschriften: [],
});
const ref = { positionId: "a", pruefpunktId: "ak0" };

test("Mehrere Mängel an einem Prüfpunkt: anlegen, einzeln ändern, Fotos je Mangel", () => {
  let d = setzeMangel(doc(), ref, { text: "Kratzer", frist: "" });
  d = setzeMangel(d, ref, { id: "m2", text: "Delle", frist: "2027-01-05" });
  d = { ...d, fotos: [{ id: "f1", mangelId: findeMangel(d, ref)!.id, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }, { id: "f2", mangelId: "m2", path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }] };
  assert.deepEqual(maengelVon(d, ref).map((m) => m.text), ["Kratzer", "Delle"]);
  assert.equal(positionStatus(d.positionen[0]), "mangel");
  d = setzeMangel(d, ref, { id: "m2", text: "Delle groß", frist: "" });
  assert.deepEqual(maengelVon(d, ref).map((m) => m.text), ["Kratzer", "Delle groß"]);
  assert.equal(new Set(d.maengel.map((m) => m.sort)).size, 2, "jeder Mangel eigene Nummer");
  assert.equal(maengelPositionen(d).length, 1);

  // Einen löschen: Status bleibt Mangel, solange noch einer da ist.
  let r = loescheMangel(d, "m2");
  assert.deepEqual(r.entfernteFotos, ["f2"]);
  assert.equal(r.doc.positionen[0].pruefpunkte[0].status, "mangel");
  r = loescheMangel(r.doc, findeMangel(r.doc, ref)!.id);
  assert.equal(r.doc.positionen[0].pruefpunkte[0].status, "offen");

  // i. O. setzen entfernt alle Mängel des Punkts samt Fotos.
  const io = setzeStatus(d, ref, "io");
  assert.equal(io.doc.maengel.length, 0);
  assert.deepEqual(io.entfernteFotos.sort(), ["f1", "f2"]);
  // Prüfpunkt entfernen entfernt alle seine Mängel.
  assert.equal(entfernePruefpunkt(d, "a", "ak0").doc.maengel.length, 0);
});

test("Objektfotos je Prüfpunkt; ohne Prüfpunkt an der Position; Prüfpunkt löschen lässt das Foto an der Position", () => {
  let d = fuegeObjektFotoHinzu(doc(), "a", { id: "o1", breite: 10, hoehe: 10 });
  d = fuegeObjektFotoHinzu(d, "a", { id: "o2", breite: 10, hoehe: 10 }, "ak1");
  assert.deepEqual(objektFotosVon(d, "a", null).map((f) => f.id), ["o1"]);
  assert.deepEqual(objektFotosVon(d, "a", "ak1").map((f) => f.id), ["o2"]);
  assert.equal(objektFotosVon(d, "a").length, 2);
  assert.throws(() => fuegeObjektFotoHinzu(d, "a", { id: "o3", breite: 1, hoehe: 1 }, "gibt-es-nicht"));
  const ohne = entfernePruefpunkt(d, "a", "ak1").doc;
  assert.deepEqual(objektFotosVon(ohne, "a", null).map((f) => f.id).sort(), ["o1", "o2"]);
  // Mapping: Zuordnung geht hin und zurück; Altdaten ohne Feld schicken kein pruefpunkt_id mit.
  const rows = docToRows({ ...d, objektFotos: d.objektFotos!.map((f) => ({ ...f, path: `x/${f.id}.jpg` })) });
  assert.deepEqual(rows.objektfotos!.map((r) => r.pruefpunkt_id), [null, "ak1"]);
  assert.equal(rowsToDoc(rows).objektFotos!.find((f) => f.id === "o2")!.pruefpunktId, "ak1");
  const alt = docToRows({ ...doc(), objektFotos: [{ id: "o9", positionId: "a", path: "p", breite: 1, hoehe: 1, aufgenommenAt: "" }] });
  assert.equal("pruefpunkt_id" in alt.objektfotos![0], false);
});

test("Position duplizieren: direkt darunter, neue N-Nummer, Texte kopiert, kein Status/Mangel/Foto/Bemerkung", () => {
  let d = setzeMangel(doc(), ref, { text: "Kratzer", frist: "" });
  d = fuegeObjektFotoHinzu(d, "a", { id: "o1", breite: 1, hoehe: 1 });
  d = setzeStatus(d, { positionId: "a", pruefpunktId: "ak1" }, "io").doc;
  const { doc: n, neuId } = duplizierePosition(d, "a");
  assert.deepEqual(n.positionen.map((p) => p.id), ["a", neuId, "b"]);
  const k = n.positionen[1];
  assert.equal(k.nr, "N2");
  assert.equal(k.raumId, "r1");
  assert.deepEqual([k.titel, k.menge, k.einheit, k.langtext], ["Pos a", "2", "Stk", "Lang"]);
  assert.deepEqual(k.pruefpunkte.map((x) => [x.textDe, x.textEn, x.status]), [["Optik", "Optik EN", "offen"], ["Funktion", "Funktion EN", "offen"]]);
  assert.ok(k.pruefpunkte.every((x) => !x.id.startsWith("ak")), "neue IDs");
  assert.equal(k.bemerkung, "");
  assert.equal(positionStatus(k), "offen");
  assert.equal(n.maengel.length, 1, "Mangel nicht kopiert");
  assert.equal(objektFotosVon(n, neuId).length, 0, "Fotos nicht kopiert");
  assert.deepEqual(n.positionen.map((p) => p.sort), [0, 1, 2]);
});

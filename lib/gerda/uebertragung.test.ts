import test from "node:test";
import assert from "node:assert/strict";
import type { BehebungPunkt } from "../abnahme/behebung.ts";
import { baueHauptaufgabe, baueTeilaufgabe, erstelleVorschau, knopfText, type UebertragProtokoll } from "./uebertragung.ts";
import { vorschlagGerdaPerson } from "./person.ts";

const punkt = (o: Partial<BehebungPunkt>): BehebungPunkt => ({
  punktKey: "k", positionId: "p", pruefpunktId: null, mangelId: null, art: "mangel", raum: "Küche", titel: "3 Hochschrank",
  bemerkung: "Kante beschädigt", frist: "", verantwortlich: "intern", firma: "", behobenAt: null, sort: 0, id: "b0", ...o,
});
const prot: UebertragProtokoll = {
  id: "P1", status: "abgeschlossen", kommissionNr: "260050", kunde: "Costantini", projekt: "Neubau EFH", titel: "Abnahme 01",
  datum: "2026-12-04T09:30:00Z", mitarbeiterId: "M1", mitarbeiterName: "Tobias Steinwendtner",
};
const tobias = { id: "M1", name: "Tobias Steinwendtner", gerdaPerson: "Tobi" };

const punkte = [
  punkt({ id: "b1", sort: 2, art: "mangel" }),
  punkt({ id: "b2", sort: 1, art: "fehlt", bemerkung: "" }),
  punkt({ id: "b3", sort: 3, art: "nicht_pruefbar", verantwortlich: null }),
  punkt({ id: "b4", sort: 4, verantwortlich: "extern", firma: "Glaserei" }),
  punkt({ id: "b5", sort: 5, behobenAt: "2026-12-10T10:00:00Z" }),
];

test("Umfang: Mangel/Fehlt/Nicht prüfbar; extern und behoben ausgelassen; nach Reihenfolge", () => {
  const v = erstelleVorschau({ protokoll: prot, punkte, verknuepft: new Set(), mitarbeiter: tobias });
  assert.equal(v.blockiert, null);
  assert.equal(v.person, "Tobi");
  assert.deepEqual(v.neu.map((p) => p.id), ["b2", "b1", "b3"]);
  assert.deepEqual(v.ausgelassen.map((a) => [a.punkt.id, a.grund]), [["b4", "extern"], ["b5", "behoben"]]);
  assert.equal(knopfText(v), "In Gerda übertragen");
});

test("zweiter Klick: nur neue Punkte; alles schon übertragen → blockiert", () => {
  const v = erstelleVorschau({ protokoll: prot, punkte, verknuepft: new Set(["b1", "b2"]), mitarbeiter: tobias });
  assert.deepEqual(v.neu.map((p) => p.id), ["b3"]);
  assert.equal(v.bereitsUebertragen, 2);
  assert.equal(knopfText(v), "1 neuen Punkt zu Gerda hinzufügen");
  const alle = erstelleVorschau({ protokoll: prot, punkte, verknuepft: new Set(["b1", "b2", "b3"]), mitarbeiter: tobias });
  assert.match(alle.blockiert ?? "", /schon in Gerda/);
  // Ein verknüpfter, inzwischen behobener Punkt zählt als „schon übertragen“, nicht als „behoben“
  const v2 = erstelleVorschau({ protokoll: prot, punkte: [punkt({ id: "b9", behobenAt: "x" })], verknuepft: new Set(["b9"]), mitarbeiter: tobias });
  assert.equal(v2.ausgelassen.length, 0);
});

test("Blockier-Fälle", () => {
  assert.match(erstelleVorschau({ protokoll: { ...prot, status: "in_arbeit" }, punkte, verknuepft: new Set(), mitarbeiter: tobias }).blockiert ?? "", /nicht abgeschlossen/);
  assert.match(erstelleVorschau({ protokoll: { ...prot, mitarbeiterId: null }, punkte, verknuepft: new Set(), mitarbeiter: null }).blockiert ?? "", /kein durchführender/);
  assert.match(erstelleVorschau({ protokoll: prot, punkte, verknuepft: new Set(), mitarbeiter: { ...tobias, gerdaPerson: null } }).blockiert ?? "", /keiner Gerda-Person/);
  assert.match(erstelleVorschau({ protokoll: prot, punkte: [punkte[3], punkte[4]], verknuepft: new Set(), mitarbeiter: tobias }).blockiert ?? "", /Keine übertragbaren/);
});

test("Mapping Hauptaufgabe und Teilaufgaben", () => {
  const jetzt = new Date("2026-12-18T23:30:00Z"); // in Berlin schon der 19.12.
  const h = baueHauptaufgabe(prot, "Tobi", { id: "H", jetzt, behebungLink: "https://x/abnahme/protokoll/P1/behebung" });
  assert.equal(h.bezeichnung, "Mängel Abnahme 04.12.2026 – Abnahme 01");
  assert.equal(h.aufgabe, "Neubau EFH\nMängelliste: https://x/abnahme/protokoll/P1/behebung");
  assert.deepEqual([h.person, h.kunde, h.kommissions_nummer, h.eingetragen_am], ["Tobi", "Costantini", "260050", "2026-12-19"]);
  const ohne = baueHauptaufgabe({ ...prot, titel: "", projekt: "", kommissionNr: "" }, "Tobi", { id: "H", jetzt, behebungLink: "L" });
  assert.equal(ohne.bezeichnung, "Mängel Abnahme 04.12.2026");
  assert.equal(ohne.aufgabe, "Mängelliste: L");

  const t1 = baueTeilaufgabe(punkt({ id: "b1", frist: "2026-12-30", sort: 7 }), h, { id: "T1" });
  assert.deepEqual(
    [t1.bezeichnung, t1.aufgabe, t1.deadline, t1.sort_order, t1.behebung_id, t1.person, t1.kunde],
    ["Küche – 3 Hochschrank", "Mangel: Kante beschädigt", "2026-12-30", 7, "b1", "Tobi", "Costantini"]
  );
  const t2 = baueTeilaufgabe(punkt({ raum: " ", art: "nicht_pruefbar", bemerkung: "", frist: "" }), h, { id: "T2" });
  assert.deepEqual([t2.bezeichnung, t2.aufgabe, t2.deadline], ["3 Hochschrank", "Nicht prüfbar", ""]);
});

test("Gerda-Person vorbelegen: gleicher Vorname, Anfang des Vornamens, eindeutig, frei", () => {
  const personen = ["Kay", "Nic", "Noah", "Pit", "Tobi", "Eddy"];
  assert.equal(vorschlagGerdaPerson("Kay Grabner", personen), "Kay");
  assert.equal(vorschlagGerdaPerson("Tobias Steinwendtner", personen), "Tobi");
  assert.equal(vorschlagGerdaPerson("Edmund Laabs", personen), null);
  assert.equal(vorschlagGerdaPerson("Nic Rappold", personen, new Set(["Nic"])), null);
  assert.equal(vorschlagGerdaPerson("", personen), null);
  assert.equal(vorschlagGerdaPerson("Pit", ["Pi", "Pit"]), "Pit");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { gruppiereZugaenge, sortiereSpalten } from "./zugaenge-reihen.ts";

const r = (name: string, isAdmin = false) => ({ name, isAdmin });

test("CEO/Admin zuerst, dann Mitarbeiter, je Gruppe alphabetisch", () => {
  const gruppen = gruppiereZugaenge([
    r("Nic Rappold"),
    r("Kay Grabner", true),
    r("Janne Bär"),
    r("Edmund Laabs", true),
    r("Mailin Hug"),
  ]);
  assert.deepEqual(
    gruppen.map((g) => [g.title, g.rows.map((x) => x.name)]),
    [
      ["CEO und Admin", ["Edmund Laabs", "Kay Grabner"]],
      ["Mitarbeiter", ["Janne Bär", "Mailin Hug", "Nic Rappold"]],
    ]
  );
});

test("Umlaute und Groß-/Kleinschreibung sortieren deutsch", () => {
  const [g] = gruppiereZugaenge([r("Zoe"), r("ärne"), r("Anna"), r("bert")]);
  assert.deepEqual(g.rows.map((x) => x.name), ["Anna", "ärne", "bert", "Zoe"]);
});

test("Leere Gruppen fallen weg, Eingabe bleibt unverändert", () => {
  const input = [r("B"), r("A")];
  const gruppen = gruppiereZugaenge(input);
  assert.equal(gruppen.length, 1);
  assert.equal(gruppen[0].key, "mitarbeiter");
  assert.deepEqual(input.map((x) => x.name), ["B", "A"]);
});

test("Spalten alphabetisch nach Titel", () => {
  const apps = [{ title: "Werkstatt" }, { title: "Abnahme" }, { title: "PandaCAD" }, { title: "Gerda" }];
  assert.deepEqual(sortiereSpalten(apps).map((a) => a.title), ["Abnahme", "Gerda", "PandaCAD", "Werkstatt"]);
  assert.equal(apps[0].title, "Werkstatt");
});

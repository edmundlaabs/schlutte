import { test } from "node:test";
import assert from "node:assert/strict";
import { englischFuerPruefpunkt, pruefpunktVorschlaege, zaehlePruefpunkte } from "./pruefpunkt-tags.ts";
import type { ProtokollDoc, Vorlage } from "./types.ts";

const punkt = (id: string, textDe: string) => ({ id, sort: 0, textDe, textEn: "", status: "offen" as const, bemerkung: "" });
const doc = {
  positionen: [
    { pruefpunkte: [punkt("1", "Funktion"), punkt("2", "Oberfläche")] },
    { pruefpunkte: [punkt("3", "Kanten"), punkt("4", "Neu lokal")] },
  ],
} as unknown as ProtokollDoc;
const vorlagen = [{ aktiv: true, punkte: [{ de: "Beschläge", en: "" }, { de: "Kanten", en: "" }] }, { aktiv: false, punkte: [{ de: "Inaktiv", en: "" }] }] as unknown as Vorlage[];

test("zaehlePruefpunkte: Häufigkeit absteigend, Gleichstand alphabetisch, Dubletten zusammengeführt, feste ohne", () => {
  const r = zaehlePruefpunkte(["Kanten", " kanten ", "Fugen", "Abdeckung", "OPTIK", "Funktion", "led-beleuchtung", "", "Fugen", "KANTEN"]);
  assert.deepEqual(r, [{ text: "Kanten", n: 3 }, { text: "Fugen", n: 2 }, { text: "Abdeckung", n: 1 }]);
  assert.equal(zaehlePruefpunkte(["a", "b", "c"], 2).length, 2);
});

test("Vorschläge: erst Optik, Funktion, LED-Beleuchtung, dann Server-Häufigkeit mit lokalen Texten, dann Vorlagen", () => {
  const haeufig = [{ text: "Kanten", n: 9 }, { text: "Oberfläche", n: 4 }, { text: "Abdeckung", n: 4 }, { text: "optik", n: 99 }];
  assert.deepEqual(pruefpunktVorschlaege(doc, haeufig, vorlagen), ["Optik", "Funktion", "LED-Beleuchtung", "Kanten", "Abdeckung", "Oberfläche", "Neu lokal", "Beschläge"]);
});

test("Vorschläge: gesetzte Punkte fallen weg (auch feste), Maximum, offline ohne Serverliste", () => {
  assert.deepEqual(pruefpunktVorschlaege(doc, [], vorlagen, ["FUNKTION", "kanten"]), ["Optik", "LED-Beleuchtung", "Neu lokal", "Oberfläche", "Beschläge"]);
  assert.deepEqual(pruefpunktVorschlaege(doc, [], [], [], 2), ["Optik", "Funktion"]);
});

test("Englische Texte der festen Prüfpunkte", () => {
  assert.equal(englischFuerPruefpunkt(" led-beleuchtung "), "LED lighting");
  assert.equal(englischFuerPruefpunkt("Optik"), "Appearance");
  assert.equal(englischFuerPruefpunkt("Kanten"), "");
});

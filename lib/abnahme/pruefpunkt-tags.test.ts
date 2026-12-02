import { test } from "node:test";
import assert from "node:assert/strict";
import { pruefpunktVorschlaege } from "./pruefpunkt-tags.ts";
import type { ProtokollDoc, Vorlage } from "./types.ts";

const punkt = (id: string, textDe: string) => ({ id, sort: 0, textDe, textEn: "", status: "offen" as const, bemerkung: "" });
const doc = {
  positionen: [
    { pruefpunkte: [punkt("1", "Funktion"), punkt("2", "Oberfläche")] },
    { pruefpunkte: [punkt("3", "funktion"), punkt("4", "Kanten")] },
  ],
} as unknown as ProtokollDoc;
const vorlagen = [{ aktiv: true, punkte: [{ de: "Beschläge", en: "" }, { de: "Kanten", en: "" }] }, { aktiv: false, punkte: [{ de: "Inaktiv", en: "" }] }] as unknown as Vorlage[];

test("Vorschläge: häufigste zuerst, ohne Duplikate, ohne bereits gesetzte, nur aktive Vorlagen", () => {
  assert.deepEqual(pruefpunktVorschlaege(doc, vorlagen), ["Funktion", "Kanten", "Oberfläche", "Beschläge"]);
  assert.deepEqual(pruefpunktVorschlaege(doc, vorlagen, ["FUNKTION", "kanten"]), ["Oberfläche", "Beschläge"]);
  assert.deepEqual(pruefpunktVorschlaege(doc, vorlagen, [], 2), ["Funktion", "Kanten"]);
});

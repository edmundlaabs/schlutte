import test from "node:test";
import assert from "node:assert/strict";
import { berechneAenderungen, fuehreZusammen, standardWahl } from "./abgleich.ts";
import { leeresProtokoll, neuerRaum } from "./edit.ts";
import type { ProtokollDoc } from "./types.ts";

// 1.17.0: Eine Zuweisung im Büro erhöht rev. Eine ältere Kopie auf einem Gerät darf den neuen Mitarbeiter beim Abgleich
// nicht still zurücksetzen – außer der Mitarbeiter wurde auf dem Gerät bewusst geändert.

function basisDoc(): ProtokollDoc {
  let d = leeresProtokoll({ id: "p", mitarbeiterId: "alt", mitarbeiterName: "Alter Mitarbeiter" });
  d = { ...d, kunde: "Meier", status: "in_arbeit", rev: 3 };
  return neuerRaum(d, "Flur").doc;
}
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const zugewiesen = (d: ProtokollDoc): ProtokollDoc => ({ ...klon(d), mitarbeiterId: "neu", mitarbeiterName: "Neue Mitarbeiterin", rev: 4 });

test("Normalfall: Gerät hat Mitarbeiter nicht geändert → Server-Zuweisung gewinnt", () => {
  const b = basisDoc();
  const l = { ...klon(b), ort: "Basel" }; // auf dem Gerät etwas anderes geändert
  const s = zugewiesen(b);
  const a = berechneAenderungen(b, l, s).find((x) => x.key === "kopf:mitarbeiter")!;
  assert.equal(a.von, "server");
  assert.equal(standardWahl(a), "server");
  const m = fuehreZusammen(b, l, s, {});
  assert.equal(m.mitarbeiterId, "neu");
  assert.equal(m.ort, "Basel");
});

test("Ältere Kopie ohne Basis: Server-Zuweisung ist vorausgewählt (vorher: Gerät)", () => {
  const b = basisDoc();
  const s = zugewiesen(b);
  const a = berechneAenderungen(null, klon(b), s).find((x) => x.key === "kopf:mitarbeiter")!;
  assert.equal(a.von, "beide");
  assert.equal(a.ohneBasis, true);
  assert.equal(standardWahl(a), "server");
  assert.equal(fuehreZusammen(null, klon(b), s, {}).mitarbeiterId, "neu");
  // Andere Kopffelder ohne Basis behalten die bisherige Vorauswahl (Gerät).
  const ort = berechneAenderungen(null, { ...klon(b), ort: "Basel" }, s).find((x) => x.key === "kopf:ort")!;
  assert.equal(standardWahl(ort), "lokal");
});

test("Auf dem Gerät bewusst geändert (mit Basis): Gerät bleibt vorausgewählt, Server wählbar", () => {
  const b = basisDoc();
  const l = { ...klon(b), mitarbeiterId: "geraet", mitarbeiterName: "Am Gerät gewählt" };
  const s = zugewiesen(b);
  const a = berechneAenderungen(b, l, s).find((x) => x.key === "kopf:mitarbeiter")!;
  assert.equal(a.von, "beide");
  assert.equal(standardWahl(a), "lokal");
  assert.equal(fuehreZusammen(b, l, s, {}).mitarbeiterId, "geraet");
  assert.equal(fuehreZusammen(b, l, s, { "kopf:mitarbeiter": "server" }).mitarbeiterId, "neu");
});

import test from "node:test";
import assert from "node:assert/strict";
import { anzahlDateien, formatGroesse, fotoSumme, grossHinweis, sortiereGruppen, summeBytes, type DateiGruppe } from "./dateien.ts";

test("formatGroesse: eine Nachkommastelle, KB für kleine Dateien", () => {
  assert.equal(formatGroesse(56_600_000), "54,0 MB");
  assert.equal(formatGroesse(10 * 1024 * 1024 + 300_000), "10,3 MB");
  assert.equal(formatGroesse(2048), "2 KB");
  assert.equal(formatGroesse(null), "–");
});

test("grossHinweis erst über 50 MB, nicht bei der Mail-Fassung", () => {
  assert.equal(grossHinweis(40 * 1024 * 1024, "intern"), "");
  assert.match(grossHinweis(56 * 1024 * 1024, "intern"), /Mail-Fassung/);
  assert.equal(grossHinweis(56 * 1024 * 1024, "mail"), "");
});

test("fotoSumme zählt 1600-px-Dateien und summiert alle Varianten", () => {
  const s = fotoSumme([
    { name: "protokoll/a/fotos/1.jpg", size: 100 }, { name: "protokoll/a/fotos/1.thumb.jpg", size: 10 }, { name: "protokoll/a/fotos/1.orig.jpg", size: 1000 },
    { name: "protokoll/a/unterschriften/u.png", size: 5 }, { name: "protokoll/a/abnahme.pdf", size: 7 },
  ]);
  assert.deepEqual(s, { anzahl: 1, bytes: 1110 });
});

const g = (datum: string, size: number): DateiGruppe => ({
  key: datum, titel: "t", datum, status: "abgeschlossen", link: "/",
  aktuell: [{ art: "intern", label: "x", datum, size, href: "", ansehenHref: "", hinweis: "" }], aelter: [], fotos: { anzahl: 2, bytes: 10 },
});

test("Gruppen: neueste zuerst, Summen", () => {
  const l = sortiereGruppen([g("2026-11-01", 5), g("2026-12-01", 7)]);
  assert.equal(l[0].datum, "2026-12-01");
  assert.equal(summeBytes(l), 5 + 7 + 20);
  assert.equal(anzahlDateien(l), 4);
});

test("fotoSumme 1.12: Nachher-Fotos der Mängelliste getrennt gezählt", () => {
  const objekte = [
    { name: "protokoll/a/fotos/1.jpg", size: 100 },
    { name: "protokoll/a/behebung/n1.jpg", size: 50 },
    { name: "protokoll/a/behebung/n1.thumb.jpg", size: 10 },
    { name: "protokoll/a/behebung/n1.orig.jpg", size: 200 },
    { name: "protokoll/a/behebung/n2.jpg", size: 40 },
  ];
  assert.deepEqual(fotoSumme(objekte), { anzahl: 1, bytes: 100 });
  assert.deepEqual(fotoSumme(objekte, "behebung"), { anzahl: 2, bytes: 300 });
});

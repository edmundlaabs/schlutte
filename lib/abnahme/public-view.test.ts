import test from "node:test";
import assert from "node:assert/strict";
import { baueModell, sammlePfade } from "./public-view.ts";
import { istGesperrt, meldeFehlversuch, zuruecksetzenFuerTest } from "./public-rate-limit.ts";
import { leeresProtokoll, neuePosition, neuerRaum } from "./edit.ts";
import { setzeMangel } from "./logic.ts";
import type { ProtokollDoc } from "./types.ts";

function doc(): ProtokollDoc {
  let d: ProtokollDoc = { ...leeresProtokoll({ id: "p1", mitarbeiterId: "emp-geheim", mitarbeiterName: "Max" }), kunde: "Wagener", kommissionNr: "250148", kundeEmail: "kunde@example.com", status: "abgeschlossen", abgeschlossenAt: "2026-11-27T10:00:00Z" };
  const r = neuerRaum(d, "Küche");
  d = r.doc;
  const p = neuePosition(d, r.raum.id, { titel: "Schrank" });
  d = p.doc;
  d = setzeMangel(d, { positionId: p.position.id, pruefpunktId: null }, { text: "Kratzer", frist: "" });
  const mangel = d.maengel[0];
  return {
    ...d,
    fotos: [
      { id: "alt", mangelId: mangel.id, path: "protokoll/p1/fotos/alt.jpg", breite: 1600, hoehe: 1200, aufgenommenAt: "" },
      { id: "neu", mangelId: mangel.id, path: "protokoll/p1/fotos/neu.jpg", pathThumb: "protokoll/p1/fotos/neu.thumb.jpg", pathOriginal: "protokoll/p1/fotos/neu.orig.jpg", breite: 1600, hoehe: 1200, aufgenommenAt: "" },
    ],
    objektFotos: [{ id: "o1", positionId: p.position.id, path: "protokoll/p1/fotos/o1.jpg", breite: 1600, hoehe: 1200, aufgenommenAt: "" }],
  };
}

test("Modell: Alte Fotos nutzen path für Raster und Lightbox, neue Vorschau/Original", () => {
  const d = doc();
  const signed = Object.fromEntries(sammlePfade(d).map((p) => [p, `https://signed/${p}`]));
  const m = baueModell(d, signed, true);
  const [alt, neu] = m.maengel[0].fotos;
  assert.equal(alt.vorschau, "https://signed/protokoll/p1/fotos/alt.jpg");
  assert.equal(alt.original, "https://signed/protokoll/p1/fotos/alt.jpg");
  assert.equal(neu.vorschau, "https://signed/protokoll/p1/fotos/neu.thumb.jpg");
  assert.equal(neu.original, "https://signed/protokoll/p1/fotos/neu.orig.jpg");
  assert.equal(m.maengelFotoAnzahl, 2);
  assert.equal(m.objektFotoAnzahl, 1);
  assert.match(m.maengel[0].fotos[0].caption, /^M1\.1 · Kratzer/);
});

test("Modell enthält keine Mitarbeiter-IDs, E-Mail-Adressen oder Speicherpfade", () => {
  const d = doc();
  const signed = Object.fromEntries(sammlePfade(d).map((p) => [p, `https://signed/x`]));
  const json = JSON.stringify(baueModell(d, signed, true));
  assert.ok(!json.includes("emp-geheim"));
  assert.ok(!json.includes("kunde@example.com"));
  assert.ok(!json.includes("protokoll/p1/"));
});

test("Pfade zum Signieren: Vorschau und Original je Foto, ohne Duplikate", () => {
  const p = sammlePfade(doc());
  assert.equal(new Set(p).size, p.length);
  assert.ok(p.includes("protokoll/p1/fotos/neu.thumb.jpg") && p.includes("protokoll/p1/fotos/neu.orig.jpg"));
});

test("Rate-Limit: nach 30 Fehlversuchen gesperrt, Fenster läuft ab, andere IPs unberührt", () => {
  zuruecksetzenFuerTest();
  const t0 = 1_000_000;
  for (let i = 0; i < 29; i++) meldeFehlversuch("1.2.3.4", t0);
  assert.equal(istGesperrt("1.2.3.4", t0), false);
  meldeFehlversuch("1.2.3.4", t0);
  assert.equal(istGesperrt("1.2.3.4", t0), true);
  assert.equal(istGesperrt("5.6.7.8", t0), false);
  assert.equal(istGesperrt("1.2.3.4", t0 + 11 * 60 * 1000), false);
});

test("Modell: „fehlt“ erscheint als offener Punkt mit Art und eigenem Zähler; keine Raum-Unterschriften mehr", () => {
  let d = doc();
  const pos = d.positionen[0];
  d = setzeMangel(d, { positionId: pos.id, pruefpunktId: null }, { text: "", frist: "" }, "fehlt");
  const m = baueModell(d, {}, false);
  assert.equal(m.maengel[0].art, "fehlt");
  assert.equal(m.maengel[0].text, "Fehlt");
  assert.equal(m.raeume[0].zaehler.fehlt, 1);
  assert.equal(m.raeume[0].zaehler.mangel, 0);
  assert.equal(m.raeume[0].positionen[0].status, "fehlt");
  assert.ok(!("signaturen" in m.raeume[0]));
});

test("Modell 1.12: Fotos am Prüfpunkt erscheinen dort, Mangel nennt den Prüfpunkt", () => {
  let d = doc();
  const r = d.raeume[0];
  const p2 = neuePosition(d, r.id, { titel: "Garderobe", pruefpunkte: [{ de: "Funktion", en: "Function" }] });
  d = p2.doc;
  const k = p2.position.pruefpunkte[0];
  d = setzeMangel(d, { positionId: p2.position.id, pruefpunktId: k.id }, { text: "klemmt", frist: "" });
  d = { ...d, objektFotos: [...(d.objektFotos ?? []), { id: "o2", positionId: p2.position.id, pruefpunktId: k.id, path: "protokoll/p1/fotos/o2.jpg", breite: 1, hoehe: 1, aufgenommenAt: "" }] };
  const m = baueModell(d, {}, false);
  const pos = m.raeume[0].positionen.find((x) => x.titel === "Garderobe")!;
  assert.equal(pos.fotos.length, 0, "nicht doppelt an der Position");
  assert.equal(pos.pruefpunkte[0].fotos.length, 1);
  assert.match(pos.pruefpunkte[0].fotos[0].caption, /Funktion$/);
  assert.equal(m.objektFotoAnzahl, 2);
  assert.equal(m.maengel.find((x) => x.text === "klemmt")?.pruefpunkt, "Funktion");
});

test("Modell 1.12: Titel Teilabnahme, keine Teilnehmer-E-Mail, Grabnerordner nur bei neuen Protokollen", () => {
  const d: ProtokollDoc = { ...doc(), abnahmeArt: "teilabnahme", grabnerordner: true, pflegeanleitung: false, teilnehmer: [{ name: "Erika", rolle: "Architekt", email: "geheim@example.com" }], weitereMitarbeiter: [{ employeeId: "e2", name: "Tobi Test" }] };
  const m = baueModell(d, {}, true);
  assert.equal(m.dokTitel, "Teilabnahme");
  assert.deepEqual(m.weitereMitarbeiter, ["Tobi Test"]);
  assert.equal(m.grabnerordner, true);
  assert.ok(!JSON.stringify(m).includes("geheim@example.com"));
  const alt = baueModell(doc(), {}, true);
  assert.equal(alt.dokTitel, "Abnahmeprotokoll");
  assert.equal(alt.grabnerordner, null, "Altdaten: Zeile ausgeblendet");
  assert.equal(baueModell({ ...d, sprache: "en" }, {}, true).teilnehmer[0].rolle, "Architect");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { erkenneFormat, extractPdfPages, parseProfactoPdf, parseProfactoSeiten } from "./pdf-text.ts";
import { ansprechpartnerAusAnrede, fugeWZusammen, parseProfactoAbPages, teileEtage } from "./profacto-ab.ts";
import { buildDocFromParsed } from "../build.ts";
import type { PdfPage, TextItem } from "./types.ts";

// Echte Auftragsbestätigung (Kundendaten): PDF und Erwartungswerte des Kopfs liegen nur lokal (.gitignore).
const AB = fileURLToPath(new URL("./__fixtures__/Auftragsbestaetigung.pdf", import.meta.url));
const ERWARTUNG = fileURLToPath(new URL("./__fixtures__/Auftragsbestaetigung.erwartung.json", import.meta.url));
const LISTE = fileURLToPath(new URL("./__fixtures__/Ang0--1731724496.pdf", import.meta.url));
// Kundendaten, nur lokal (.gitignore); ohne Datei werden die Tests übersprungen.
const skipAb = existsSync(AB) ? false : "Fixture __fixtures__/Auftragsbestaetigung.pdf fehlt (nur lokal)";
const skipKopf = skipAb || (existsSync(ERWARTUNG) ? false : "__fixtures__/Auftragsbestaetigung.erwartung.json fehlt (nur lokal)");
type Erwartung = { kommissionNr: string; projekt: string; kunde: string; ort: string; ansprechpartner: string; abNr: string; abDatum: string; sachbearbeiter: string };
const erwartung = (): Erwartung => JSON.parse(readFileSync(ERWARTUNG, "utf8"));
const skipListe = existsSync(LISTE) ? false : "Fixture __fixtures__/Ang0--1731724496.pdf fehlt (nur lokal)";

async function pdfjs() {
  return (await import("pdfjs-dist/legacy/build/pdf.mjs")) as never;
}
async function parseAb() {
  return parseProfactoPdf(new Uint8Array(readFileSync(AB)), await pdfjs());
}

test("AB: Format erkannt, alte Positionsliste bleibt Positionsliste", { skip: skipAb || skipListe }, async () => {
  const ab = await extractPdfPages(new Uint8Array(readFileSync(AB)), await pdfjs());
  const liste = await extractPdfPages(new Uint8Array(readFileSync(LISTE)), await pdfjs());
  assert.equal(erkenneFormat(ab), "auftragsbestaetigung");
  assert.equal(erkenneFormat(liste), "positionsliste");
  assert.equal(parseProfactoSeiten(liste).format, "positionsliste");
  assert.equal(parseProfactoSeiten(liste).positionen.length, 20); // alter Parser unverändert
});

test("AB: Kopf (Kommission, Projekt, Kunde, Ort, Ansprechpartner, Info)", { skip: skipKopf }, async () => {
  const r = await parseAb();
  const e = erwartung();
  assert.equal(r.format, "auftragsbestaetigung");
  assert.match(r.kommissionNr, /^\d{6}$/);
  assert.equal(r.kommissionNr, e.kommissionNr);
  assert.equal(r.projekt, e.projekt);
  assert.equal(r.kunde, e.kunde);
  assert.equal(r.kopf?.ort, e.ort);
  assert.equal(r.kopf?.ansprechpartner, e.ansprechpartner);
  assert.equal(r.kopf?.abNr, e.abNr);
  assert.equal(r.kopf?.abDatum, e.abDatum);
  assert.equal(r.kopf?.sachbearbeiter, e.sachbearbeiter);
  assert.deepEqual(r.warnings, []);
});

test("AB: 3 Räume mit Etage, 9 Positionen mit Raumzuordnung", { skip: skipAb }, async () => {
  const r = await parseAb();
  const raeume = r.positionen.filter((p) => p.typ === "raum");
  assert.deepEqual(raeume.map((p) => [p.etage, p.titel]), [["2. OG", "Küche"], ["2. OG", "Besprechungsraum"], ["2. OG", "Geschäftsführerbüro"]]);
  const pos = r.positionen.filter((p) => p.typ !== "raum");
  assert.deepEqual(pos.map((p) => p.nr), ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  assert.ok(pos.every((p) => p.typ === "abnahme"));
  const raumVon = Object.fromEntries(pos.map((p) => [p.nr, p.raum]));
  for (const nr of ["1", "2", "3"]) assert.equal(raumVon[nr], "Küche");
  for (const nr of ["4", "5", "6", "7"]) assert.equal(raumVon[nr], "Besprechungsraum");
  for (const nr of ["8", "9"]) assert.equal(raumVon[nr], "Geschäftsführerbüro"); // Pos. 9: Seite 3 ohne neue Raumzeile

  const doc = buildDocFromParsed(r, [], { id: "x", mitarbeiterId: null, mitarbeiterName: "" });
  assert.deepEqual(doc.raeume.map((x) => `${x.etage}|${x.name}`), ["2. OG|Küche", "2. OG|Besprechungsraum", "2. OG|Geschäftsführerbüro"]);
  assert.equal(doc.positionen.length, 9);
  assert.ok(doc.positionen.every((p) => p.pruefpunkte.length === 0 && p.relevant));
  assert.ok(doc.ort.trim(), "Ort aus dem Adressblock");
  assert.equal(doc.ort, r.kopf?.ort);
  assert.equal(doc.abnehmerName, r.kopf?.ansprechpartner);
});

test("AB: Titel (zweizeilig, Schreibfehler bleiben), Menge/Einheit", { skip: skipAb }, async () => {
  const r = await parseAb();
  const p = (nr: string) => r.positionen.find((x) => x.typ !== "raum" && x.nr === nr)!;
  assert.equal(p("4").titel, "Aufbereitung der Oberflächen des Besprechungstisches.");
  assert.equal(p("6").titel, "Reperatur der Seitenblende neben dem Hochschrank im Besprechungszimmer");
  assert.deepEqual([p("1").menge, p("1").einheit], ["1", "Std."]);
  assert.deepEqual([p("2").menge, p("2").einheit], ["1", "Stk"]);
  assert.match(p("6").langtext, /Wandverkleidung/); // „W andverkleidung“ aus pdf.js repariert
});

test("AB: Kulanz genau bei 2, 3, 6; keine Preise oder Fußtexte im Langtext", { skip: skipAb }, async () => {
  const r = await parseAb();
  const pos = r.positionen.filter((p) => p.typ !== "raum");
  assert.deepEqual(pos.filter((p) => p.kulanz).map((p) => p.nr), ["2", "3", "6"]);
  for (const p of r.positionen) {
    for (const verboten of ["Kulanz", "Aufwand auf Nachweis", "75,00", "€", "Zwischensumme", "Übertrag", "MwSt", "Widerruf"]) {
      assert.ok(!p.langtext.includes(verboten), `Pos. ${p.nr}: „${verboten}“ im Langtext`);
      if (verboten !== "Kulanz") assert.ok(!p.titel.includes(verboten), `Pos. ${p.nr}: „${verboten}“ im Titel`);
    }
  }
});

// ── Synthetische Seiten (ohne PDF) ──

const it = (str: string, x: number, y: number, bold = false): TextItem => ({ str, x, y, bold });
/** Tabellenkopf wie in der AB (Seite 1 zusätzlich mit Briefkopf). */
function seite(items: TextItem[], ersteSeite = true): PdfPage {
  const kopf = ersteSeite
    ? [
        it("Kunde GmbH", 71, 195), it("Musterweg 1", 71, 206), it("79400 Kandern", 71, 218),
        it("Auftragsbestätigung", 354, 200, true),
        it("Projekt-Nr. 260500", 71, 314, true), it("Testprojekt", 71, 327, true),
      ]
    : [it("Auftragsbestätigung 1", 257, 180, true)];
  const y = ersteSeite ? 407 : 222;
  return {
    height: 842,
    items: [...kopf, it("Pos.", 71, y), it("Anz.", 112, y), it("ME", 133, y), it("Bezeichnung", 173, y), it("Einzelpreis", 427, y), it("Gesamtpreis", 510, y), ...items],
  };
}

test("Synthetisch: zweizeiliger Titel ohne Langtext direkt gefolgt von Raum", () => {
  const r = parseAb_([
    seite([
      it("EG Flur", 173, 430, true),
      it("1", 93, 450), it("2 Stk", 125, 450), it("Garderobe mit", 173, 450, true), it("100,00", 447, 450), it("€", 558, 450),
      it("Spiegelfront", 173, 460, true),
      it("OG Bad", 173, 482, true),
      it("2", 93, 502), it("1 Stk", 125, 502), it("Waschtisch", 173, 502, true),
      it("Zwischensumme:", 408, 720),
    ]),
  ]);
  assert.equal(r.format, "auftragsbestaetigung");
  const p = r.positionen;
  assert.deepEqual(p.map((x) => `${x.typ}:${x.etage ?? ""}:${x.titel}`), ["raum:EG:Flur", "abnahme::Garderobe mit Spiegelfront", "raum:OG:Bad", "abnahme::Waschtisch"]);
  assert.equal(p[1].raum, "Flur");
  assert.equal(p[3].raum, "Bad");
  assert.equal(p[1].langtext, "");
  assert.deepEqual([p[1].menge, p[1].einheit], ["2", "Stk"]);
});

test("Synthetisch: Raum direkt am Seitenanfang, Seite 2 mit Kopf, Ende bei Gesamtbetrag", () => {
  const r = parseAb_([
    seite([
      it("Küche", 173, 431, true),
      it("1", 93, 450), it("1 Std.", 125, 450), it("Montage", 173, 450, true),
      it("Text Seite 1", 173, 470),
      it("Es gelten unsere Allgemeinen Geschäftsbedingungen", 98, 736),
    ]),
    seite([
      it("___________________________", 70, 228),
      it("2. UG Keller", 173, 246, true),
      it("2", 93, 266), it("3 Stk", 125, 266), it("Regal", 173, 266, true),
      it("Kulanz.", 173, 286),
      it("Gesamtbetrag Netto:", 298, 368), it("100,00", 505, 368),
      it("Nicht mehr lesen", 173, 400, true),
    ], false),
    seite([it("99", 93, 300), it("Widerruf", 173, 300, true)], false),
  ]);
  const raeume = r.positionen.filter((x) => x.typ === "raum");
  assert.deepEqual(raeume.map((x) => `${x.etage}|${x.titel}`), ["|Küche", "2. UG|Keller"]);
  const pos = r.positionen.filter((x) => x.typ !== "raum");
  assert.deepEqual(pos.map((x) => x.nr), ["1", "2"]);
  assert.equal(pos[1].raum, "Keller");
  assert.equal(pos[1].kulanz, true);
  assert.equal(pos[1].langtext, "");
  assert.equal(pos[0].kulanz, false);
});

test("Synthetisch: Position ohne Raum → Raum „Allgemein“, Warnung", () => {
  const r = parseAb_([seite([it("1", 93, 450), it("1 Stk", 125, 450), it("Kulanz-Reparatur", 173, 450, true), it("Langtext", 173, 470)])]);
  const p = r.positionen;
  assert.equal(p.length, 1);
  assert.equal(p[0].raum, null);
  assert.equal(p[0].kulanz, true); // „Kulanz“ im Titel: Titel bleibt
  assert.equal(p[0].titel, "Kulanz-Reparatur");
  assert.ok(r.warnings.some((w) => w.includes("Allgemein")));
  const doc = buildDocFromParsed(r, [], { id: "x", mitarbeiterId: null, mitarbeiterName: "" });
  assert.deepEqual(doc.raeume.map((x) => x.name), ["Allgemein"]);
  assert.equal(doc.positionen[0].kulanz, true);
});

test("Synthetisch: ohne fettes „Auftragsbestätigung“ bleibt es eine Positionsliste", () => {
  const p = seite([]);
  p.items = p.items.map((i) => (i.str === "Auftragsbestätigung" ? { ...i, bold: false } : i));
  assert.equal(erkenneFormat([p]), "positionsliste");
});

test("Hilfsfunktionen: Etage, Anrede, W-Reparatur", () => {
  assert.deepEqual(teileEtage("2. OG Küche"), { etage: "2. OG", name: "Küche" });
  assert.deepEqual(teileEtage("2.OG Bad"), { etage: "2. OG", name: "Bad" });
  assert.deepEqual(teileEtage("EG - Flur"), { etage: "EG", name: "Flur" });
  assert.deepEqual(teileEtage("Egon-Zimmer"), { etage: "", name: "Egon-Zimmer" });
  assert.deepEqual(teileEtage("OG"), { etage: "", name: "OG" });
  assert.equal(ansprechpartnerAusAnrede("Hallo Max,"), "Max");
  assert.equal(ansprechpartnerAusAnrede("Sehr geehrter Herr Müller,"), "Müller");
  assert.equal(ansprechpartnerAusAnrede("Sehr geehrte Damen und Herren,"), null);
  assert.equal(ansprechpartnerAusAnrede("wir bedanken uns"), null);
  assert.equal(fugeWZusammen("Die W andverkleidung und W inkel, WC bleibt"), "Die Wandverkleidung und Winkel, WC bleibt");
});

function parseAb_(pages: PdfPage[]) {
  assert.equal(erkenneFormat(pages), "auftragsbestaetigung");
  return parseProfactoAbPages(pages);
}

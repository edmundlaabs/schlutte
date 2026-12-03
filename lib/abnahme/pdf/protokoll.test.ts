import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { erzeugeProtokollPdf } from "./protokoll.ts";
import { buildDocFromParsed } from "../build.ts";
import { parseProfactoPdf } from "../parser/pdf-text.ts";
import { raumAlleIo, setzeMangel, setzeMehrere, setzeUnterschrift } from "../logic.ts";
import type { ProtokollDoc, Vorlage } from "../types.ts";
import { leeresProtokoll, neuePosition, neuerRaum } from "../edit.ts";

const fixture = fileURLToPath(new URL("../parser/__fixtures__/Ang0--1731724496.pdf", import.meta.url));
const fontDir = fileURLToPath(new URL("../../../public/fonts/", import.meta.url));
const loader = async (n: string) => new Uint8Array(readFileSync(fontDir + n));
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

const vorlagen: Vorlage[] = [
  { id: "v1", moebeltyp: "Schrank", titelDe: "Schrank", titelEn: "Cabinet", aktiv: true, sort: 1,
    punkte: [{ de: "Schubladen Funktion", en: "Drawers function" }, { de: "Oberfläche", en: "Surface" }, { de: "geputzt", en: "Cleaned" }] },
  { id: "v2", moebeltyp: "Garderobe", titelDe: "Garderobe", titelEn: "Wardrobe", aktiv: true, sort: 2,
    punkte: [{ de: "LED-Beleuchtung", en: "LED lighting" }, { de: "Oberfläche", en: "Surface" }] },
];

async function textDerSeiten(pdfBytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBytes) }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push((tc.items as { str: string }[]).map((x) => x.str).join(" "));
  }
  return out;
}

async function fertigesDoc(): Promise<ProtokollDoc> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const parsed = await parseProfactoPdf(new Uint8Array(readFileSync(fixture)), pdfjs as never);
  let d = buildDocFromParsed(parsed, vorlagen, { id: "p1", mitarbeiterId: "e1", mitarbeiterName: "Eddy Laabs" });
  d = { ...d, ort: "Uitikon", kunde: "Emily Hoon & Stephan Raemy", teilnehmer: [{ name: "Emily Hoon", rolle: "Kunde" }], beginnAt: "2026-11-20T09:00:00Z" };
  for (const r of d.raeume) d = raumAlleIo(d, r.id);
  const rel = d.positionen.filter((p) => p.relevant);
  d = setzeMangel(d, { positionId: rel[0].id, pruefpunktId: rel[0].pruefpunkte[0]?.id ?? null }, { text: "Kratzer an der Front links, bitte nacharbeiten. ".repeat(4), frist: "2026-12-15" });
  d = setzeMehrere(d, [rel[1].id], "nicht_pruefbar");
  d = { ...d, fotos: [{ id: "f1", mangelId: d.maengel[0].id, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }] };
  // Altdaten: eine frühere Raum-Unterschrift darf das PDF nicht stören (wird nicht mehr gezeichnet)
  d = setzeUnterschrift(d, { id: "u1", bezug: "raum", bezugId: d.raeume[0].id, name: "Emily Hoon", rolle: "Kunde" }).doc;
  d = setzeUnterschrift(d, { id: "u2", bezug: "schluss_kunde", bezugId: null, name: "Emily Hoon", rolle: "Kunde" }).doc;
  d = setzeUnterschrift(d, { id: "u3", bezug: "schluss_mitarbeiter", bezugId: null, name: "Eddy Laabs", rolle: "Mitarbeiter" }).doc;
  return { ...d, status: "abgeschlossen", abgeschlossenAt: "2026-11-20T11:30:00Z", bemerkung: "Alles in Ordnung bis auf den genannten Mangel." };
}

const skip = existsSync(fixture) ? false : "Fixture fehlt (nur lokal)";

test("PDF Abnahmeprotokoll: Seitenzahl, Fuß, alle Positionen (auch Anhang) und Langtexte enthalten", { skip }, async () => {
  const doc = await fertigesDoc();
  const bilder = new Map([["u1", { bytes: PNG, mime: "image/png" }], ["u2", { bytes: PNG, mime: "image/png" }], ["u3", { bytes: PNG, mime: "image/png" }]]);
  const bytes = await erzeugeProtokollPdf(doc, { fonts: loader, bilder });
  writeFileSync(process.env.ABNAHME_TEST_PDF_OUT ?? "/dev/null", bytes);
  const seiten = await textDerSeiten(bytes);
  assert.ok(seiten.length >= 5, `Seiten: ${seiten.length}`);
  seiten.forEach((txt, i) => {
    assert.ok(txt.includes(`Seite ${i + 1} von ${seiten.length}`), `Fuß Seite ${i + 1}`);
    assert.ok(txt.includes("260081") && txt.includes("Emily Hoon"), `Kommission/Kunde Seite ${i + 1}`);
  });
  const alles = seiten.join(" ").replace(/\s+/g, " ");
  // Alle Positionstitel (auch ausgeblendete im Anhang) und ein Langtext-Ausschnitt je Position
  for (const p of doc.positionen) {
    assert.ok(alles.includes(p.titel.split(" ")[0]), `Titel fehlt: ${p.titel}`);
  }
  assert.ok(alles.includes("Anhang: nicht Gegenstand der Abnahme"));
  assert.ok(alles.includes("Gestalterische Projektierung"));
  assert.ok(alles.includes("Offene Mängel") && alles.includes("Kratzer an der Front"));
  assert.ok(!alles.includes("Mängelliste"), "keine separate Mängelliste am Ende mehr");
  assert.ok(alles.includes("Schlussunterschriften"));
  assert.ok(!alles.includes("Unterschrift Raum") && !alles.includes("Unterschrift zum Mangel"), "keine Raum-/Mangel-Unterschriften mehr");
});

test("PDF: „fehlt“ erscheint rot markiert in Übersicht, Kurzliste und Position (DE und EN)", { skip }, async () => {
  const doc = await fertigesDoc();
  const rel = doc.positionen.filter((p) => p.relevant);
  const ziel = rel[2];
  const mit = setzeMangel(doc, { positionId: ziel.id, pruefpunktId: ziel.pruefpunkte[0]?.id ?? null }, { text: "Griff liegt nicht vor", frist: "2026-12-20" }, "fehlt");
  const de = (await textDerSeiten(await erzeugeProtokollPdf(mit, { fonts: loader, bilder: new Map() }))).join(" ").replace(/\s+/g, " ");
  assert.ok(de.includes("fehlt") && de.includes("Griff liegt nicht vor"));
  assert.ok(/M\d · fehlt/.test(de), "Eintrag „M<n> · fehlt“ in der Kurzliste bzw. an der Position");
  const en = (await textDerSeiten(await erzeugeProtokollPdf({ ...mit, sprache: "en" }, { fonts: loader, bilder: new Map() }))).join(" ").replace(/\s+/g, " ");
  assert.ok(/M\d · missing/.test(en));
});

test("PDF Englisch + Dateiname", { skip }, async () => {
  const doc = { ...(await fertigesDoc()), sprache: "en" as const };
  const bytes = await erzeugeProtokollPdf(doc, { fonts: loader, bilder: new Map() });
  const alles = (await textDerSeiten(bytes)).join(" ");
  assert.ok(alles.includes("Acceptance record"));
  assert.ok(alles.includes("Open defects"));
  assert.ok(!alles.includes("List of defects"));
  assert.ok(alles.includes("Page 1 of"));
});

/** Manuell angelegtes Protokoll ohne Kommission (braucht keine Profacto-Fixture). */
function manuellOhneKommission(sprache: "de" | "en"): ProtokollDoc {
  let d = leeresProtokoll({ id: "m1", mitarbeiterId: "e1", mitarbeiterName: "Eddy Laabs" });
  d = { ...d, kunde: "Anna Muster", sprache, ort: "Kandern", beginnAt: "2026-11-25T09:00:00Z" };
  d = neuerRaum(d, "Flur").doc;
  d = neuePosition(d, d.raeume[0].id, { titel: "Garderobe", menge: "1", einheit: "Stk", vorlageId: "v2", pruefpunkte: vorlagen[1].punkte }).doc;
  return { ...d, status: "in_arbeit" };
}

test("PDF ohne Kommission: Kopf und Fuß zeigen „ohne Kommission“, kein Anhang, kein Absturz", async () => {
  const bytes = await erzeugeProtokollPdf(manuellOhneKommission("de"), { fonts: loader, bilder: new Map() });
  const seiten = await textDerSeiten(bytes);
  const alles = seiten.join(" ").replace(/\s+/g, " ");
  assert.ok(alles.includes("ohne Kommission"));
  assert.ok(alles.includes("Anna Muster"));
  assert.ok(alles.includes("Garderobe"));
  assert.ok(!alles.includes("Anhang: nicht Gegenstand der Abnahme"), "ohne ausgeblendete Positionen kein Anhang");
  seiten.forEach((txt, i) => assert.ok(txt.includes("ohne Kommission · Anna Muster"), `Fuß Seite ${i + 1}`));
});

test("PDF ohne Kommission auf Englisch", async () => {
  const bytes = await erzeugeProtokollPdf(manuellOhneKommission("en"), { fonts: loader, bilder: new Map() });
  const alles = (await textDerSeiten(bytes)).join(" ");
  assert.ok(alles.includes("no commission"));
  assert.ok(alles.includes("Acceptance record"));
});

test("PDF: Objektfoto bei einer i. O.-Position wird gezeichnet", async () => {
  const d = manuellOhneKommission("de");
  const pid = d.positionen[0].id;
  const mit: ProtokollDoc = { ...d, objektFotos: [{ id: "of1", positionId: pid, path: null, breite: 1, hoehe: 1, aufgenommenAt: "2026-11-26T10:00:00Z" }] };
  const bytes = await erzeugeProtokollPdf(mit, { fonts: loader, bilder: new Map([["of1", { bytes: PNG, mime: "image/png" }]]) });
  const alles = (await textDerSeiten(bytes)).join(" ").replace(/\s+/g, " ");
  assert.ok(alles.includes("1 · Foto 1"), "Bildunterschrift Position · Foto 1");
});

test("PDF 1.12: Foto unter seinem Prüfpunkt, mehrere Mängel je Prüfpunkt einzeln nummeriert", async () => {
  let d = manuellOhneKommission("de");
  const p = d.positionen[0];
  const k = p.pruefpunkte[0];
  const k2 = p.pruefpunkte[1];
  d = setzeMangel(d, { positionId: p.id, pruefpunktId: k.id }, { text: "Erster Mangel am Punkt", frist: "" });
  d = setzeMangel(d, { positionId: p.id, pruefpunktId: k.id }, { id: "m-zwei", text: "Zweiter Mangel am Punkt", frist: "" });
  const mit: ProtokollDoc = {
    ...d,
    objektFotos: [
      { id: "ofk", positionId: p.id, pruefpunktId: k.id, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" },
      { id: "ofp", positionId: p.id, pruefpunktId: null, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" },
    ],
  };
  const bilder = new Map([["ofk", { bytes: PNG, mime: "image/png" }], ["ofp", { bytes: PNG, mime: "image/png" }]]);
  const alles = (await textDerSeiten(await erzeugeProtokollPdf(mit, { fonts: loader, bilder }))).join(" ").replace(/\s+/g, " ");
  const kText = k.textDe;
  const iFotoK = alles.indexOf(`${p.nr} · ${kText} · Foto 1`);
  assert.ok(iFotoK > 0, "Bildunterschrift mit Prüfpunkt");
  assert.ok(iFotoK < alles.indexOf(k2.textDe, iFotoK), "Prüfpunkt-Foto steht vor dem nächsten Prüfpunkt");
  assert.ok(alles.includes(`${p.nr} · Foto 1`), "Positionsfoto weiterhin unter den Prüfpunkten");
  assert.ok(/M1 · Mangel[^]*Erster Mangel am Punkt/.test(alles));
  assert.ok(/M2 · Mangel[^]*Zweiter Mangel am Punkt/.test(alles));
});

test("PDF 1.12: Teilabnahme im Titel, Rollen, weitere Mitarbeiter, Grabnerordner (DE/EN); Altdaten ohne Grabnerordner-Zeile", async () => {
  for (const sprache of ["de", "en"] as const) {
    const d0 = manuellOhneKommission(sprache);
    const p = d0.positionen[0];
    let d = setzeMangel(d0, { positionId: p.id, pruefpunktId: null }, { text: "Kratzer", frist: "" });
    d = { ...d, teilnehmer: [{ name: "Erika Demo", rolle: "Architekt", email: "e@example.com" }], weitereMitarbeiter: [{ employeeId: "e9", name: "Tobi Test" }], grabnerordner: true };
    const alles = (await textDerSeiten(await erzeugeProtokollPdf(d, { fonts: loader, bilder: new Map() }))).join(" ").replace(/\s+/g, " ");
    assert.ok(alles.includes(sprache === "en" ? "Partial acceptance" : "Teilabnahme"), "Titel");
    assert.ok(alles.includes(sprache === "en" ? "Erika Demo (Architect)" : "Erika Demo (Architekt)"), "Rolle");
    assert.ok(!alles.includes("e@example.com"), "keine Teilnehmer-E-Mail im PDF");
    assert.ok(alles.includes("Tobi Test"), "weitere Mitarbeiter");
    assert.ok(alles.includes(sprache === "en" ? "Grabner folder handed over" : "Grabnerordner übergeben"));
  }
  const alt: ProtokollDoc = { ...manuellOhneKommission("de"), status: "abgeschlossen", abgeschlossenAt: "2026-11-20T11:30:00Z" };
  const altText = (await textDerSeiten(await erzeugeProtokollPdf(alt, { fonts: loader, bilder: new Map() }))).join(" ");
  assert.ok(altText.includes("Abnahmeprotokoll"));
  assert.ok(!altText.includes("Grabnerordner"), "Altdaten: keine Grabnerordner-Zeile");
});

test("PDF 1.12 neu erzeugt: abgeschlossener Stand bleibt maßgeblich (Art, Namen, Prüfpunkt-Foto, Teilnehmer, Grabnerordner)", async () => {
  // Abgeschlossenes Protokoll mit allen 1.12-Inhalten, so wie „PDF neu erzeugen“ es aus dem Serverstand bekommt.
  const d0 = manuellOhneKommission("de");
  const p = d0.positionen[0];
  const k = p.pruefpunkte[0];
  let d = setzeMangel(d0, { positionId: p.id, pruefpunktId: k.id }, { text: "Erster Mangel", frist: "" });
  d = setzeMangel(d, { positionId: p.id, pruefpunktId: k.id }, { id: "m-b", text: "Zweiter Mangel", frist: "" });
  const geschlossen: ProtokollDoc = {
    ...d,
    mitarbeiterName: "Erika Beispiel-Muster", // Block A: voller Name „Vorname Nachname“ aus employees.name
    weitereMitarbeiter: [{ employeeId: "e2", name: "Max Zweiter" }],
    teilnehmer: [{ name: "Anna Muster", rolle: "Kunde", email: "anna@example.com" }],
    grabnerordner: false,
    abnahmeArt: "teilabnahme",
    objektFotos: [{ id: "ofk", positionId: p.id, pruefpunktId: k.id, path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }],
    status: "abgeschlossen",
    abgeschlossenAt: "2026-12-03T11:30:00Z",
  };
  const bilder = new Map([["ofk", { bytes: PNG, mime: "image/png" }]]);
  const text = async (doc: ProtokollDoc) => (await textDerSeiten(await erzeugeProtokollPdf(doc, { fonts: loader, bilder }))).join(" ").replace(/\s+/g, " ");
  const alles = await text(geschlossen);
  assert.ok(alles.includes("Teilabnahme"), "gespeicherte Art gilt");
  assert.ok(alles.includes("Erika Beispiel-Muster"), "voller Mitarbeitername");
  assert.ok(alles.includes("Max Zweiter"), "weitere Mitarbeiter");
  assert.ok(alles.includes("Anna Muster (Kunde)"), "Teilnehmer mit Rolle");
  assert.ok(!alles.includes("anna@example.com"), "keine Teilnehmer-E-Mail");
  assert.ok(alles.includes("Grabnerordner übergeben"), "neues Protokoll: Zeile auch bei „nein“");
  assert.ok(alles.includes(`${p.nr} · ${k.textDe} · Foto 1`), "Prüfpunkt-Foto");
  assert.ok(/M1 · Mangel[^]*Erster Mangel/.test(alles) && /M2 · Mangel[^]*Zweiter Mangel/.test(alles), "mehrere Mängel je Prüfpunkt");

  // Abgeschlossen ist abgeschlossen: Auch wenn heute keine offenen Punkte mehr da wären, bleibt der Titel.
  const ohneOffene: ProtokollDoc = { ...geschlossen, maengel: [] };
  assert.ok((await text(ohneOffene)).includes("Teilabnahme"));
  // Und umgekehrt: als Abnahme geschlossen bleibt Abnahme, auch mit Mängeln.
  assert.ok(!(await text({ ...geschlossen, abnahmeArt: "abnahme" })).includes("Teilabnahme"));
  // Zweimal erzeugt = gleicher Inhalt (keine Zufallsanteile im Text).
  assert.equal(await text(geschlossen), alles);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { docToRows, rowsToDoc } from "./mapping.ts";
import { leeresProtokoll, neuePosition, neuerRaum, aenderePosition } from "./edit.ts";
import { aenderePositionDaten, fuegePositionHinzu, kulanzNummern } from "./logic.ts";
import { berechneAenderungen } from "./abgleich.ts";
import { erzeugeZweiteAbnahme } from "./folge.ts";
import { erzeugeNachtrag } from "./nachtrag.ts";
import { kulanzZeile } from "./i18n.ts";
import { baueModell } from "./public-view.ts";
import { erzeugeProtokollPdf } from "./pdf/protokoll.ts";
import type { ProtokollDoc } from "./types.ts";

function doc(): ProtokollDoc {
  let d = leeresProtokoll({ id: "p", mitarbeiterId: "m", mitarbeiterName: "Anna" });
  d = { ...d, kunde: "Muster GmbH", kommissionNr: "260500" };
  d = neuerRaum(d, "Küche").doc;
  d = neuerRaum(d, "Besprechungsraum").doc;
  const [k, b] = d.raeume;
  d = neuePosition(d, k.id, { nr: "1", titel: "Alu-Schutzprofil" }).doc;
  d = neuePosition(d, k.id, { nr: "2", titel: "Fugen einstellen", kulanz: true }).doc;
  d = neuePosition(d, b.id, { nr: "6", titel: "Seitenblende", kulanz: true }).doc;
  d = neuePosition(d, k.id, { nr: "3", titel: "LED", kulanz: true }).doc;
  return d;
}
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
/** Position wie von einem Gerät vor 1.16.0: ohne Feld `kulanz`. */
const ohneFeld = <P extends { kulanz?: boolean }>(p: P): P => {
  const q = { ...p };
  delete q.kulanz;
  return q;
};

test("Mapping: Kulanz-Roundtrip", () => {
  const d = doc();
  const rows = docToRows(d);
  assert.deepEqual(rows.positionen.map((r) => r.kulanz), [false, true, true, true]);
  const zurueck = rowsToDoc(rows);
  assert.deepEqual(zurueck.positionen.map((p) => p.kulanz), [false, true, true, true]);
});

test("Mapping: Dokument ohne Feld (älteres Gerät) sendet keine Spalte; Lesen ohne Spalte = false", () => {
  const d = doc();
  const alt = { ...d, positionen: d.positionen.map(ohneFeld) };
  const rows = docToRows(alt);
  assert.ok(rows.positionen.every((r) => !("kulanz" in r)));
  assert.ok(rowsToDoc(rows).positionen.every((p) => p.kulanz === false));
});

test("Mapping: gemischtes Dokument sendet die Spalte für alle Positionen (kein NULL im Upsert)", () => {
  const d = doc();
  const gemischt = { ...d, positionen: d.positionen.map((p, i) => (i === 0 ? ohneFeld(p) : p)) };
  const rows = docToRows(gemischt);
  assert.deepEqual(rows.positionen.map((r) => r.kulanz), [false, true, true, true]);
});

test("Bearbeiten: neue Position in der Begehung, Daten ändern setzt/entfernt Kulanz", () => {
  let d = doc();
  d = fuegePositionHinzu(d, d.raeume[0].id, { titel: "Neu", kulanz: true });
  const neu = d.positionen[d.positionen.length - 1];
  assert.equal(neu.kulanz, true);
  d = aenderePositionDaten(d, neu.id, { nr: neu.nr, titel: "Neu", menge: "", einheit: "", langtext: "", kulanz: false });
  assert.equal(d.positionen.find((p) => p.id === neu.id)!.kulanz, false);
  // Ohne Angabe bleibt der Wert unverändert.
  d = aenderePosition(d, neu.id, { kulanz: true });
  d = aenderePositionDaten(d, neu.id, { nr: neu.nr, titel: "Neu 2", menge: "", einheit: "", langtext: "" });
  assert.equal(d.positionen.find((p) => p.id === neu.id)!.kulanz, true);
});

test("Abgleich: Kulanz-Änderung ist ein Unterschied, fehlendes Feld ≙ nein", () => {
  const basis = doc();
  const lokal = aenderePosition(klon(basis), basis.positionen[0].id, { kulanz: true });
  const aend = berechneAenderungen(basis, lokal, klon(basis));
  assert.equal(aend.length, 1);
  assert.match(aend[0].lokal ?? "", /Kulanz/);
  // Älteres Gerät ohne Feld vs. Server mit false: kein Scheinunterschied.
  const ohne = { ...basis, positionen: basis.positionen.map((p) => (p.kulanz ? p : ohneFeld(p))) };
  assert.deepEqual(berechneAenderungen(basis, ohne, klon(basis)), []);
});

test("2. Abnahme und Nachtrag übernehmen Kulanz", () => {
  const d = doc();
  const kul = d.positionen.find((p) => p.nr === "6")!;
  const zweite = erzeugeZweiteAbnahme(d, [{ positionId: kul.id, pruefpunktId: null }], "z");
  assert.equal(zweite.positionen[0].kulanz, true);
  const nt = erzeugeNachtrag(d, [], "n");
  assert.deepEqual(nt.positionen.map((p) => p.kulanz), d.positionen.map((p) => p.kulanz));
});

test("Zusammenfassung: Nummern in Protokollreihenfolge, nur relevante, Zeile nur mit Kulanz", () => {
  let d = doc();
  assert.deepEqual(kulanzNummern(d), ["2", "3", "6"]);
  assert.equal(kulanzZeile(kulanzNummern(d), "de"), "Auf Kulanz ausgeführt: Pos. 2, 3, 6");
  assert.equal(kulanzZeile(kulanzNummern(d), "en"), "Carried out as goodwill: Items 2, 3, 6");
  d = aenderePosition(d, d.positionen.find((p) => p.nr === "3")!.id, { relevant: false });
  assert.deepEqual(kulanzNummern(d), ["2", "6"]);
  d = { ...d, positionen: d.positionen.map((p) => ({ ...p, kulanz: false })) };
  assert.equal(kulanzZeile(kulanzNummern(d), "de"), null);
});

test("Online-Protokoll: Kennzeichnung und Zusammenfassung im Modell", () => {
  const m = baueModell(doc(), {}, false);
  assert.deepEqual(m.kulanzNummern, ["2", "3", "6"]);
  const pos = m.raeume.flatMap((r) => r.positionen);
  assert.deepEqual(pos.filter((p) => p.kulanz).map((p) => p.nr).sort(), ["2", "3", "6"]);
});

const fontDir = fileURLToPath(new URL("../../public/fonts/", import.meta.url));
const loader = async (n: string) => new Uint8Array(readFileSync(fontDir + n));
async function pdfText(d: ProtokollDoc): Promise<string> {
  const bytes = await erzeugeProtokollPdf(d, { fonts: loader, bilder: new Map() });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  const out: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) out.push(((await (await pdf.getPage(i)).getTextContent()).items as { str: string }[]).map((x) => x.str).join(" "));
  return out.join("\n");
}

test("PDF: „· Kulanz“ am Titel und Zusammenfassungszeile nur mit Kulanz-Positionen", async () => {
  const mit = await pdfText(doc());
  assert.match(mit, /Auf Kulanz ausgeführt: Pos\. 2, 3, 6/);
  assert.match(mit, /· Kulanz/);
  const ohneDoc = doc();
  const ohne = await pdfText({ ...ohneDoc, positionen: ohneDoc.positionen.map((p) => ({ ...p, kulanz: false })) });
  assert.doesNotMatch(ohne, /Kulanz/);
  const en = await pdfText({ ...doc(), sprache: "en" });
  assert.match(en, /Carried out as goodwill: Items 2, 3, 6/);
  assert.match(en, /· Goodwill/);
});

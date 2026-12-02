import test from "node:test";
import assert from "node:assert/strict";
import { leitePfadeAb, pfadFuer, pfadWarnungen, thumbPfadVon, uploadFehlerText, type BlobKurz } from "./pfade.ts";
import type { ProtokollDoc } from "./types.ts";

const doc = (): ProtokollDoc =>
  ({
    id: "P1", pdfPath: null, pdfMailPath: null,
    fotos: [{ id: "f1", mangelId: "m", path: null, pathThumb: null, breite: 1, hoehe: 1, aufgenommenAt: "" }, { id: "f2", mangelId: "m", path: "protokoll/P1/fotos/f2.jpg", pathThumb: null, breite: 1, hoehe: 1, aufgenommenAt: "" }],
    objektFotos: [{ id: "o1", positionId: "p", path: null, breite: 1, hoehe: 1, aufgenommenAt: "" }],
    kundenwuensche: [],
    unterschriften: [{ id: "u1", bezug: "schluss_kunde", bezugId: null, name: "K", rolle: "Kunde", bildPath: null, zeitpunkt: "" }],
  }) as unknown as ProtokollDoc;

const blobs: BlobKurz[] = [
  { id: "f1", art: "foto", hochgeladen: true }, { id: "f1:thumb", art: "thumb", hochgeladen: true },
  { id: "f2", art: "foto", hochgeladen: true }, { id: "o1", art: "foto", hochgeladen: false },
  { id: "u1", art: "unterschrift", hochgeladen: true }, { id: "pdf:P1", art: "pdf", hochgeladen: true }, { id: "pdfmail:P1", art: "pdf", hochgeladen: true },
];

test("Abgebrochener Sync: beim zweiten Durchlauf werden alle Pfade hochgeladener Blobs ergänzt", () => {
  // Erster Sync: Upload ok (Blobs markiert), POST scheitert → `gesetzt` geht verloren. Zweiter Sync startet mit leerer Map:
  const gesetzt = new Map<string, string>();
  const n = leitePfadeAb(doc(), "P1", blobs, gesetzt);
  assert.equal(gesetzt.get("f1"), "protokoll/P1/fotos/f1.jpg");
  assert.equal(gesetzt.get("f1:thumb"), thumbPfadVon("P1", "f1"));
  assert.equal(gesetzt.get("u1"), "protokoll/P1/unterschriften/u1.png");
  assert.equal(gesetzt.get("pdf:P1"), "protokoll/P1/abnahme.pdf");
  assert.equal(gesetzt.get("pdfmail:P1"), "protokoll/P1/abnahme-mail.pdf");
  assert.equal(gesetzt.has("f2"), false, "vorhandener Pfad bleibt unberührt");
  assert.equal(gesetzt.has("o1"), false, "nicht hochgeladene Blobs bekommen keinen Pfad");
  assert.equal(gesetzt.has("f2:thumb"), false, "ohne Thumb-Blob kein Thumb-Pfad");
  assert.equal(n, 5);
});

test("Bereits gesetzte Pfade werden nicht überschrieben", () => {
  const g = new Map([["f1", "anders.jpg"]]);
  leitePfadeAb(doc(), "P1", blobs, g);
  assert.equal(g.get("f1"), "anders.jpg");
});

test("pfadFuer entspricht den bisherigen Pfaden", () => {
  assert.equal(pfadFuer("D", "unterschrift", "x", "regie"), "regie/D/unterschrift.png");
  assert.equal(pfadFuer("D", "pdf", "pdf:D", "regie"), "regie/D/regiebericht.pdf");
});

test("pfadWarnungen zählt Einträge ohne Pfad", () => {
  assert.deepEqual(pfadWarnungen(doc()), { fotos: 2, unterschriften: 1 });
});

test("413 liefert die verständliche Meldung", () => {
  assert.match(uploadFehlerText("The object exceeded the maximum allowed size", "pdf"), /PDF zu groß/);
  assert.match(uploadFehlerText("x", "foto", 413), /Datei zu groß/);
  assert.match(uploadFehlerText("boom", "foto"), /Upload fehlgeschlagen: boom/);
});

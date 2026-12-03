import { test } from "node:test";
import assert from "node:assert/strict";
import { historieTitel, historieZeilen, istNeuerPdfPfad, neuePdfPfade } from "./pdf-neu.ts";

const ID = "11111111-2222-4333-8444-555555555555";

test("PDF neu: Pfade je Fassung, eindeutig per Zeitstempel, vom Server geprüft", () => {
  const p = neuePdfPfade(ID, new Date("2026-12-03T10:20:30.123Z"));
  assert.equal(p.intern, `protokoll/${ID}/abnahme-2026-12-03T10-20-30-123Z.pdf`);
  assert.equal(p.mail, `protokoll/${ID}/abnahme-mail-2026-12-03T10-20-30-123Z.pdf`);
  assert.ok(istNeuerPdfPfad(ID, p.intern, "intern"));
  assert.ok(istNeuerPdfPfad(ID, p.mail, "mail"));
  assert.ok(!istNeuerPdfPfad(ID, p.mail, "intern"), "Mail-Pfad zählt nicht als interne Fassung");
  assert.ok(!istNeuerPdfPfad(ID, p.intern, "mail"));
  assert.ok(!istNeuerPdfPfad(ID, `protokoll/${ID}/../x/abnahme-2026.pdf`, "intern"));
  assert.ok(!istNeuerPdfPfad("99999999-2222-4333-8444-555555555555", p.intern, "intern"), "fremdes Protokoll");
});

test("PDF neu: alte Fassungen wandern in den Verlauf; ohne Migration nur die interne", () => {
  const alt = { pdfPath: "a.pdf", pdfMailPath: "m.pdf" };
  assert.deepEqual(historieZeilen(alt, { mail: "neu-m.pdf" }, true), [{ art: "intern", pdfPath: "a.pdf" }, { art: "mail", pdfPath: "m.pdf" }]);
  assert.deepEqual(historieZeilen(alt, { mail: "neu-m.pdf" }, false), [{ art: "intern", pdfPath: "a.pdf" }]);
  assert.deepEqual(historieZeilen(alt, { mail: null }, true), [{ art: "intern", pdfPath: "a.pdf" }], "Mail-PDF scheiterte: alte Mail-Fassung bleibt aktuell");
  assert.deepEqual(historieZeilen({ pdfPath: null, pdfMailPath: null }, { mail: "x" }, true), []);
  assert.equal(historieTitel(undefined), "Interne Fassung");
  assert.equal(historieTitel("mail"), "Mail-Fassung");
});

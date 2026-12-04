import { test } from "node:test";
import assert from "node:assert/strict";
import { baueAnfrageMail, baueErledigtMail, positionenJeMitarbeiter, positionsZeile, bestelllisteLink } from "./mail.ts";

const p1 = { supplier: "Würth", article: "Schrauben 4×40", articleNumber: "0153 40", quantity: 4, employeeInitials: "EL", urgent: true, deliverBy: "2026-12-12" };
const p2 = { supplier: "Sonstiges", customSupplier: "Holz Meier", article: "Eiche 20 mm", quantity: 2, employeeInitials: "ab", urgent: false, note: "geölt" };
const p3 = { supplier: "Würth", article: "Dübel", quantity: 1, employeeInitials: "AB", urgent: false };

test("Link zur Bestellliste ohne doppelten Schrägstrich", () => {
  assert.equal(bestelllisteLink("https://schlutte.vercel.app/"), "https://schlutte.vercel.app/bestellliste");
});

test("Positionszeile enthält Menge, Artikel, Nummer, Datum, Kürzel, Notiz", () => {
  assert.equal(positionsZeile(p1), "DRINGEND · 4× Schrauben 4×40 · Art. 0153 40 · bis 12.12.2026 · von EL");
  assert.equal(positionsZeile(p2, { mitMitarbeiter: false }), "2× Eiche 20 mm · geölt");
});

test("Anfrage-Mail an Noah: Betreff, alle Positionen nach Lieferant, Link", () => {
  const m = baueAnfrageMail({ positionen: [p1, p2, p3], aufgegebenVon: "Edmund Laabs", basisUrl: "https://x.test" });
  assert.equal(m.subject, "Dringend: Neue Bestellung (3 Positionen) von Edmund Laabs");
  assert.match(m.text, /^Hallo Noah,/);
  assert.match(m.text, /Würth\n• DRINGEND · 4× Schrauben[^\n]*\n• 1× Dübel · von AB/);
  assert.match(m.text, /Holz Meier\n• 2× Eiche 20 mm · von ab · geölt/);
  assert.match(m.text, /Zur Bestellliste: https:\/\/x.test\/bestellliste/);
  assert.match(m.html, /href="https:\/\/x.test\/bestellliste"/);
});

test("Erledigt-Mail: bestellt mit Bemerkung, storniert ohne", () => {
  const b = baueErledigtMail({ status: "bestellt", vorname: "Edmund", positionen: [p1], bemerkung: "Lieferung Dienstag", erledigtVon: "Noah", basisUrl: "https://x.test" });
  assert.equal(b.subject, "Noah hat deine Artikel bestellt");
  assert.match(b.text, /Hallo Edmund,/);
  assert.match(b.text, /Bemerkung von Noah:\nLieferung Dienstag/);
  assert.doesNotMatch(b.text, /von EL/);
  const s = baueErledigtMail({ status: "storniert", positionen: [p3], erledigtVon: "Noah", basisUrl: "https://x.test" });
  assert.equal(s.subject, "Noah hat deine Bestellung storniert");
  assert.match(s.text, /^Hallo,/);
  assert.doesNotMatch(s.text, /Bemerkung/);
});

test("Positionen je Mitarbeiter, Kürzel ohne Groß-/Kleinschreibung", () => {
  const m = positionenJeMitarbeiter([p1, p2, p3]);
  assert.deepEqual([...m.keys()], ["EL", "AB"]);
  assert.equal(m.get("AB")?.length, 2);
});

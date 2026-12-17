import test from "node:test";
import assert from "node:assert/strict";
import { alsDatumEingabe, alsDatumZeitEingabe, ausDatumEingabe, ausDatumZeitEingabe, datumPlausibel } from "./datum-eingabe.ts";

test("datetime-local: Hin- und Rückweg ergeben denselben Zeitpunkt (Ortszeit)", () => {
  const iso = ausDatumZeitEingabe("2026-12-15T09:30");
  assert.ok(iso);
  assert.equal(alsDatumZeitEingabe(iso), "2026-12-15T09:30");
  assert.equal(ausDatumZeitEingabe(""), null);
  assert.equal(ausDatumZeitEingabe("15.12.2026"), null);
  assert.equal(alsDatumZeitEingabe(null), "");
  assert.equal(alsDatumZeitEingabe("kein Datum"), "");
});

test("date: ohne Uhrzeit 12:00 Ortszeit, sonst bleibt die alte Uhrzeit", () => {
  const mittag = ausDatumEingabe("2026-12-10");
  assert.ok(mittag);
  assert.equal(alsDatumEingabe(mittag), "2026-12-10");
  assert.equal(new Date(mittag).getHours(), 12);
  const alt = ausDatumZeitEingabe("2026-12-17T16:45")!;
  const neu = ausDatumEingabe("2026-12-12", alt)!;
  assert.equal(alsDatumZeitEingabe(neu), "2026-12-12T16:45");
  assert.equal(ausDatumEingabe("2026-02-31"), null);
  assert.equal(ausDatumEingabe(""), null);
});

test("plausibel: nicht vor 2020, höchstens ein Tag in der Zukunft", () => {
  const jetzt = new Date("2026-12-17T12:00:00Z");
  assert.equal(datumPlausibel("2026-12-01T10:00:00Z", jetzt), true);
  assert.equal(datumPlausibel("2026-12-18T10:00:00Z", jetzt), true);
  assert.equal(datumPlausibel("2027-01-05T10:00:00Z", jetzt), false);
  assert.equal(datumPlausibel("2019-06-01T10:00:00Z", jetzt), false);
  assert.equal(datumPlausibel(null, jetzt), false);
});

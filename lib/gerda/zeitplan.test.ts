import test from "node:test";
import assert from "node:assert/strict";
import {
  berlin, einstellungText, faelligeStunden, istFaellig, kalenderwoche, naechsterVersand, normalisiere, pruefeEinstellung, slotText, slotVon,
  STANDARD_EINSTELLUNG,
} from "./zeitplan.ts";

const so11 = STANDARD_EINSTELLUNG;

test("Slot = volle Stunde; Berliner Ortszeit im Winter (UTC+1) und Sommer (UTC+2)", () => {
  assert.equal(slotVon(new Date("2026-12-20T10:07:33Z")).toISOString(), "2026-12-20T10:00:00.000Z");
  const w = berlin(new Date("2026-12-20T10:00:00Z"));
  assert.deepEqual([w.wochentag, w.stunde, w.datum], [7, 11, "2026-12-20"]);
  const s = berlin(new Date("2026-07-05T09:00:00Z"));
  assert.deepEqual([s.wochentag, s.stunde], [7, 11]);
});

test("Standard: Sonntag 11 Uhr Berlin – im Winter 10:00 UTC, im Sommer 09:00 UTC", () => {
  assert.equal(istFaellig(so11, new Date("2026-12-20T10:00:00Z")), true);
  assert.equal(istFaellig(so11, new Date("2026-12-20T11:00:00Z")), false);
  assert.equal(istFaellig(so11, new Date("2026-12-19T10:00:00Z")), false); // Samstag
  assert.equal(istFaellig(so11, new Date("2026-07-05T09:00:00Z")), true);
  assert.equal(istFaellig(so11, new Date("2026-07-05T10:00:00Z")), false);
});

test("mehrere Wochentage; aus = nie", () => {
  const e = { aktiv: true, wochentage: [1, 5], stunde: 7 };
  assert.equal(istFaellig(e, new Date("2026-12-21T06:00:00Z")), true); // Mo 07:00
  assert.equal(istFaellig(e, new Date("2026-12-25T06:00:00Z")), true); // Fr 07:00
  assert.equal(istFaellig(e, new Date("2026-12-22T06:00:00Z")), false);
  assert.equal(istFaellig({ ...e, aktiv: false }, new Date("2026-12-21T06:00:00Z")), false);
  assert.equal(naechsterVersand({ ...e, aktiv: false }, new Date()), null);
});

test("Zeitumstellung Frühjahr (29.03.2026): 02:00 fällt aus → Mail um 03:00; nicht doppelt", () => {
  // 01:00 UTC = 03:00 Sommerzeit, die Stunde davor war 01:00 Winterzeit (00:00 UTC)
  assert.deepEqual(faelligeStunden(new Date("2026-03-29T01:00:00Z")), [2, 3]);
  const zwei = { aktiv: true, wochentage: [7], stunde: 2 };
  const treffer = Array.from({ length: 24 }, (_, h) => new Date(Date.UTC(2026, 2, 28, 22 + h))).filter((s) => istFaellig(zwei, s));
  assert.deepEqual(treffer.map((d) => d.toISOString()), ["2026-03-29T01:00:00.000Z"]);
});

test("Zeitumstellung Herbst (25.10.2026): 02:00 gibt es zweimal → genau eine Mail", () => {
  const zwei = { aktiv: true, wochentage: [7], stunde: 2 };
  const slots = Array.from({ length: 26 }, (_, h) => new Date(Date.UTC(2026, 9, 24, 22 + h)));
  const treffer = slots.filter((s) => istFaellig(zwei, s));
  assert.equal(treffer.length, 1);
  assert.equal(treffer[0].toISOString(), "2026-10-25T00:00:00.000Z"); // erstes 02:00 (Sommerzeit)
  // 11 Uhr am selben Tag weiter normal (10:00 UTC Winterzeit)
  assert.equal(slots.filter((s) => istFaellig(so11, s)).map((d) => d.toISOString()).join(), "2026-10-25T10:00:00.000Z");
});

test("jede Stunde einer Woche: Standard genau einmal", () => {
  const start = Date.UTC(2026, 11, 14);
  let n = 0;
  for (let h = 0; h < 24 * 7; h++) if (istFaellig(so11, new Date(start + h * 3_600_000))) n++;
  assert.equal(n, 1);
});

test("nächster Versand, Text, KW", () => {
  const n = naechsterVersand(so11, new Date("2026-12-18T15:30:00Z"))!;
  assert.equal(n.toISOString(), "2026-12-20T10:00:00.000Z");
  assert.equal(slotText(n), "So, 20.12., 11:00");
  assert.equal(einstellungText({ aktiv: true, wochentage: [1, 5], stunde: 7 }), "Mo, Fr · 07:00");
  assert.equal(einstellungText({ ...so11, aktiv: false }), "aus");
  assert.equal(kalenderwoche(new Date("2026-12-20T10:00:00Z")), 51);
  assert.equal(kalenderwoche(new Date("2027-01-01T10:00:00Z")), 53);
});

test("Normalisieren und Prüfen", () => {
  assert.deepEqual(normalisiere(null), { aktiv: true, wochentage: [7], stunde: 11 });
  assert.deepEqual(normalisiere({ aktiv: false, wochentage: [5, 1, 1, 9], stunde: 30 }), { aktiv: false, wochentage: [1, 5], stunde: 11 });
  assert.match(pruefeEinstellung({ aktiv: true, wochentage: [], stunde: 11 }) ?? "", /Wochentag/);
  assert.equal(pruefeEinstellung({ aktiv: false, wochentage: [], stunde: 11 }), null);
  assert.match(pruefeEinstellung({ aktiv: true, wochentage: [7], stunde: 24 }) ?? "", /Stunde/);
});

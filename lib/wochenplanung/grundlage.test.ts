import { test } from "node:test";
import assert from "node:assert/strict";
import { gueltigerSatz, nettoMinuten, pruefeTage, saetze, stundenText, wochentagVon } from "./arbeitszeit.ts";
import * as R from "./rechte.ts";
import { PLANUNGSROLLEN, type Arbeitszeit, type Planungsrolle } from "./typen.ts";

const z = (employeeId: string | null, gueltigAb: string, wochentag: number, nettoMin: number): Arbeitszeit =>
  ({ employeeId, gueltigAb, wochentag, von: "07:30", bis: "17:00", pauseAb: "12:00", pauseMin: 60, nettoMin });
const STANDARD = [1, 2, 3, 4].map((t) => z(null, "2027-01-01", t, 510)).concat(z(null, "2027-01-01", 5, 360));

test("Standard: Montag bis Donnerstag 8,5 Stunden, Freitag 6, Wochenende frei", () => {
  // 11.01.2027 ist ein Montag
  const woche = [11, 12, 13, 14, 15, 16, 17].map((t) => nettoMinuten(STANDARD, "p1", `2027-01-${t}`));
  assert.deepEqual(woche, [510, 510, 510, 510, 360, 0, 0]);
  assert.equal(stundenText(510), "8,5 Std.");
  assert.equal(wochentagVon("2027-01-17"), 7);
});

test("Eigene Arbeitszeit gilt ab ihrem Datum und bleibt bei neuem Standard bestehen", () => {
  const alle = [...STANDARD, z("p1", "2027-02-01", 1, 240), z(null, "2027-03-01", 1, 480), z(null, "2027-03-01", 2, 480)];
  assert.equal(nettoMinuten(alle, "p1", "2027-01-25"), 510);
  assert.equal(nettoMinuten(alle, "p1", "2027-02-01"), 240);
  assert.equal(nettoMinuten(alle, "p1", "2027-02-02"), 0, "nicht genannter Tag ist frei");
  assert.equal(nettoMinuten(alle, "p1", "2027-03-01"), 240);
  assert.equal(nettoMinuten(alle, "p2", "2027-03-01"), 480);
  assert.equal(nettoMinuten(alle, "p2", "2027-03-05"), 0, "neuer Standard ersetzt den alten ganz");
  assert.deepEqual(gueltigerSatz(alle, "p2", "2026-12-31"), []);
  assert.equal(saetze(alle).length, 3);
});

test("Eingabeprüfung der Arbeitszeit", () => {
  const e = (x: object) => pruefeTage([{ wochentag: 1, von: "07:30", bis: "17:00", pauseAb: "12:00", pauseMin: "60", ...x }]);
  assert.deepEqual(e({}), { tage: [{ wochentag: 1, von: "07:30", bis: "17:00", pause_ab: "12:00", pause_min: 60 }] });
  assert.deepEqual(e({ pauseMin: "", pauseAb: "12:00" }), { tage: [{ wochentag: 1, von: "07:30", bis: "17:00", pause_ab: null, pause_min: 0 }] });
  for (const falsch of [{ von: "", bis: "" }, { bis: "" }, { bis: "07:00" }, { pauseMin: "570" }, { pauseMin: "1.5" }, { pauseAb: "" }, { pauseAb: "16:30" }, { pauseAb: "07:00" }]) {
    assert.ok("fehler" in e(falsch), JSON.stringify(falsch));
  }
});

test("Rechte je Planungsrolle", () => {
  const wer = (f: (r: R.PlanRecht) => boolean) => PLANUNGSROLLEN.filter((rolle: Planungsrolle) => f({ rolle, istAdmin: false }));
  assert.deepEqual(wer(R.darfVerteilen), ["leitung", "vertretung", "av", "gf"]);
  assert.deepEqual(wer(R.darfFreigeben), ["leitung", "vertretung"]);
  assert.deepEqual(wer(R.darfSollzeitenAendern), ["leitung", "vertretung", "av"]);
  assert.deepEqual(wer(R.darfEinstellungenAendern), ["leitung"]);
  assert.deepEqual(wer(R.darfPersonenAuswerten), ["leitung", "gf"]);
  assert.deepEqual(wer(R.siehtQualifikationen), ["leitung", "vertretung", "av", "gf"]);
  assert.deepEqual(wer(R.darfArbeitszeitenAendern), []);
  assert.deepEqual(wer(R.darfRollenVergeben), []);
});

test("CEO/Admin ohne Planungsrolle: nur Rollen und Arbeitszeiten", () => {
  const admin: R.PlanRecht = { rolle: null, istAdmin: true };
  assert.deepEqual([R.darfRollenVergeben(admin), R.darfArbeitszeitenAendern(admin), R.siehtEinstellungen(admin)], [true, true, true]);
  for (const f of [R.darfVerteilen, R.darfFreigeben, R.darfSollzeitenAendern, R.darfEinstellungenAendern, R.darfPersonenAuswerten, R.siehtQualifikationen]) {
    assert.equal(f(admin), false);
  }
});

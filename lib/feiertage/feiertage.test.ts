import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BUNDESLAENDER, bussUndBettag, feiertageCH, feiertageDE, feiertageImMonat, gruppiereFeiertage, jeuneGenevois, kalenderwoche,
  leseAuswahl, lundiDuJeune, monatsWochen, naefelserFahrt, type Bundesland,
} from "./index.ts";
import { feiertageBW } from "../urlaub/feiertage.ts";

const tage = (l: { datum: string; name: string }[]) => Object.fromEntries(l.map((f) => [f.datum, f.name]));

test("DE 2026: bundesweite bewegliche Feiertage", () => {
  const be = tage(feiertageDE(2026, "BE"));
  assert.equal(be["2026-04-03"], "Karfreitag");
  assert.equal(be["2026-04-06"], "Ostermontag");
  assert.equal(be["2026-05-14"], "Christi Himmelfahrt");
  assert.equal(be["2026-05-25"], "Pfingstmontag");
  assert.equal(be["2026-03-08"], "Internationaler Frauentag");
  assert.equal(be["2026-06-04"], undefined); // kein Fronleichnam in Berlin
});

test("DE 2027: bewegliche Feiertage und Länderregeln (Stichproben)", () => {
  const by = tage(feiertageDE(2027, "BY"));
  assert.equal(by["2027-03-26"], "Karfreitag");
  assert.equal(by["2027-03-29"], "Ostermontag");
  assert.equal(by["2027-05-06"], "Christi Himmelfahrt");
  assert.equal(by["2027-05-17"], "Pfingstmontag");
  assert.equal(by["2027-05-27"], "Fronleichnam");
  assert.equal(by["2027-01-06"], "Heilige Drei Könige");
  assert.equal(by["2027-11-01"], "Allerheiligen");
  assert.equal(tage(feiertageDE(2027, "SN"))["2027-11-17"], "Buß- und Bettag");
  assert.equal(tage(feiertageDE(2026, "SN"))["2026-11-18"], "Buß- und Bettag");
  assert.equal(tage(feiertageDE(2026, "TH"))["2026-09-20"], "Weltkindertag");
  assert.equal(tage(feiertageDE(2026, "SL"))["2026-08-15"], "Mariä Himmelfahrt");
  assert.equal(tage(feiertageDE(2026, "BB"))["2026-04-05"], "Ostersonntag");
  assert.equal(tage(feiertageDE(2026, "MV"))["2026-03-08"], "Internationaler Frauentag");
  for (const l of ["HB", "HH", "NI", "SH", "BB", "MV", "SN", "ST", "TH"] as Bundesland[]) assert.equal(tage(feiertageDE(2026, l))["2026-10-31"], "Reformationstag", l);
  for (const l of ["BW", "BY", "HE", "NW", "RP", "SL"] as Bundesland[]) assert.equal(tage(feiertageDE(2026, l))["2026-06-04"], "Fronleichnam", l);
  assert.equal(tage(feiertageDE(2017, "NI"))["2017-10-31"], undefined); // erst ab 2018 dauerhaft
});

test("DE: Anzahl je Land 2026 (Plausibilität)", () => {
  const n = Object.fromEntries((Object.keys(BUNDESLAENDER) as Bundesland[]).map((l) => [l, feiertageDE(2026, l).length]));
  assert.deepEqual(n, { BW: 12, BY: 12, BE: 10, BB: 12, HB: 10, HH: 10, HE: 10, MV: 11, NI: 10, NW: 11, RP: 11, SL: 12, SN: 11, ST: 11, SH: 10, TH: 11 });
});

test("DE BW stimmt mit der Urlaubs-App überein", () => {
  for (const j of [2026, 2027]) assert.deepEqual(tage(feiertageDE(j, "BW")), Object.fromEntries(feiertageBW(j)));
});

test("CH 2026/2027: Bundesfeiertag und Kantone", () => {
  assert.deepEqual(feiertageCH(2026, []).map((f) => f.datum), ["2026-08-01"]);
  const zh = tage(feiertageCH(2026, ["ZH"]));
  assert.equal(zh["2026-01-02"], "Berchtoldstag");
  assert.equal(zh["2026-05-01"], "Tag der Arbeit");
  assert.equal(zh["2026-05-14"], "Auffahrt");
  assert.equal(zh["2026-12-26"], "Stephanstag");
  const bs = tage(feiertageCH(2027, ["BS"]));
  assert.equal(bs["2027-05-01"], "Tag der Arbeit");
  assert.equal(bs["2027-01-02"], undefined);
  assert.equal(tage(feiertageCH(2027, ["BL"]))["2027-05-17"], "Pfingstmontag");
  assert.equal(tage(feiertageCH(2026, ["AG"]))["2026-01-02"], "Berchtoldstag");
  const be = tage(feiertageCH(2026, ["BE"]));
  assert.equal(be["2026-05-01"], undefined);
  assert.equal(be["2026-01-02"], "Berchtoldstag");
  const lu = tage(feiertageCH(2027, ["LU"]));
  assert.equal(lu["2027-05-27"], "Fronleichnam");
  assert.equal(lu["2027-08-15"], "Mariä Himmelfahrt");
  assert.equal(lu["2027-12-08"], "Mariä Empfängnis");
  const sg = tage(feiertageCH(2026, ["SG"]));
  assert.equal(sg["2026-11-01"], "Allerheiligen");
  assert.equal(sg["2026-01-02"], undefined);
});

test("CH Sondertage", () => {
  assert.equal(naefelserFahrt(2026), "2026-04-09"); // erster Donnerstag = Gründonnerstag → eine Woche später
  assert.equal(naefelserFahrt(2027), "2027-04-01");
  assert.equal(jeuneGenevois(2026), "2026-09-10");
  assert.equal(jeuneGenevois(2027), "2027-09-09");
  assert.equal(lundiDuJeune(2026), "2026-09-21");
  assert.equal(lundiDuJeune(2027), "2027-09-20");
  assert.equal(bussUndBettag(2026), "2026-11-18");
});

test("Kalenderwochen nach ISO 8601 und Monatsraster", () => {
  assert.equal(kalenderwoche("2026-01-01"), 1);
  assert.equal(kalenderwoche("2026-12-03"), 49);
  assert.equal(kalenderwoche("2027-01-01"), 53); // Freitag → KW 53 des Vorjahres
  assert.equal(kalenderwoche("2027-01-04"), 1);
  assert.equal(kalenderwoche("2020-12-31"), 53);
  const w = monatsWochen(2026, 12);
  assert.equal(w[0][0], "2026-11-30");
  assert.equal(w.at(-1)!.at(-1), "2027-01-03");
  assert.ok(w.every((x) => x.length === 7));
});

test("Auswahl: Monat, Gruppierung, robustes Lesen", () => {
  const a = { de: true, bundesland: "BW" as const, ch: true, kantone: ["BS" as const, "ZH" as const] };
  const dez = feiertageImMonat(2026, 12, a);
  const g = gruppiereFeiertage(dez);
  assert.deepEqual(g.find((x) => x.name === "Weihnachten")?.regionen, ["BS", "ZH"]);
  assert.ok(g.some((x) => x.land === "DE" && x.name === "1. Weihnachtstag"));
  assert.deepEqual(leseAuswahl({ bundesland: "XX", kantone: ["ZH", "XX"], ch: true }), { de: true, bundesland: "BW", ch: true, kantone: ["ZH"] });
  assert.deepEqual(leseAuswahl(null), { de: true, bundesland: "BW", ch: false, kantone: [] });
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leeresProtokoll } from "./edit.ts";
import { findeUnterschrift, setzeUnterschrift, setzeUnterschriftZeit, unterschriftDatum } from "./logic.ts";
import { baueModell } from "./public-view.ts";
import { fuehreZusammen } from "./abgleich.ts";

const quelle = (pfad: string) => readFileSync(new URL(`../../${pfad}`, import.meta.url), "utf8");

test("Zeitpunkt einer Unterschrift lässt sich ändern, ohne Name oder Bild anzufassen", () => {
  const d0 = leeresProtokoll({ id: "p1", mitarbeiterId: null, mitarbeiterName: "Tobi" });
  const { doc: d1 } = setzeUnterschrift(d0, { id: "u1", bezug: "schluss_kunde", bezugId: null, name: "Sascha", rolle: "Kunde", zeitpunkt: "2026-12-17T10:00:00.000Z" });
  const d2 = setzeUnterschriftZeit(d1, "schluss_kunde", null, "2026-12-15T08:30:00.000Z");
  const u = findeUnterschrift(d2, "schluss_kunde", null)!;
  assert.equal(u.zeitpunkt, "2026-12-15T08:30:00.000Z");
  assert.equal(u.name, "Sascha");
  assert.equal(u.id, "u1");
  // ohne Unterschrift: unverändert
  assert.equal(setzeUnterschriftZeit(d2, "schluss_mitarbeiter", null, "2026-12-15T08:30:00.000Z"), d2);
});

test("Abgleich behält das auf dem Gerät angepasste Abnahme-Datum", () => {
  const basis = { ...leeresProtokoll({ id: "p1", mitarbeiterId: null, mitarbeiterName: "Tobi" }), kunde: "Sascha" };
  const lokal = { ...basis, abnahmeAm: "2026-12-15T09:00:00.000Z" };
  const server = { ...basis, ort: "Wien" };
  assert.equal(fuehreZusammen(basis, lokal, server, {}).abnahmeAm, "2026-12-15T09:00:00.000Z");
});

test("Abschluss übernimmt das angepasste Abnahme-Datum als Abschluss-Zeitpunkt", () => {
  assert.match(quelle("lib/abnahme/abschluss.ts"), /abgeschlossenAt: doc\.abnahmeAm \?\? jetzt/);
});

test("Name aus den Kopfdaten: Vorschlag beim Unterschreiben und Text unter der Linie im PDF", () => {
  const regie = quelle("components/abnahme/begehung/RegieEditor.tsx");
  assert.match(regie, /vorschlagName=\{d\.name\.trim\(\) \|\| d\.unterschriftName/);
  assert.match(quelle("lib/abnahme/pdf/regie.ts"), /doc\.unterschriftName\.trim\(\) \|\| doc\.name\.trim\(\)/);
  const pdf = quelle("lib/abnahme/pdf/protokoll.ts");
  assert.match(pdf, /"schluss_kunde", null\), RX, w, L\.kundeRolle, \(doc\.abnehmerName \?\? ""\)\.trim\(\) \|\| doc\.kunde\)/);
  assert.match(pdf, /name\.trim\(\) \? `\$\{name\.trim\(\)\} · \$\{L\.nein\}`/);
  assert.match(quelle("components/abnahme/begehung/AbschlussView.tsx"), /const letzterKunde = abnehmerName\.trim\(\) \|\|/);
});

test("1.27.2: unter den Unterschriften steht nur das eine Protokoll-Datum", () => {
  const u = { zeitpunkt: "2026-12-11T16:14:00.000Z" };
  // abgeschlossen: Abschlussdatum gewinnt (auch nach „PDF neu erzeugen“ mit geändertem Datum)
  assert.equal(unterschriftDatum({ abgeschlossenAt: "2026-12-09T16:14:00.000Z", abnahmeAm: null }, u), "2026-12-09T16:14:00.000Z");
  // Entwurf mit eingetragenem Abnahme-Datum
  assert.equal(unterschriftDatum({ abgeschlossenAt: null, abnahmeAm: "2026-12-05T09:00:00.000Z" }, u), "2026-12-05T09:00:00.000Z");
  // ohne Datum: Rückfall auf den Unterschriftszeitpunkt
  assert.equal(unterschriftDatum({ abgeschlossenAt: null, abnahmeAm: null }, u), u.zeitpunkt);

  const d0 = { ...leeresProtokoll({ id: "p1", mitarbeiterId: null, mitarbeiterName: "Tobi" }), status: "abgeschlossen" as const, abgeschlossenAt: "2026-12-09T16:14:00.000Z" };
  const { doc: d1 } = setzeUnterschrift(d0, { id: "u1", bezug: "schluss_kunde", bezugId: null, name: "Sascha", rolle: "Kunde", zeitpunkt: "2026-12-11T16:14:00.000Z" });
  assert.deepEqual(baueModell(d1, {}, false).schluss.map((s) => s.zeitpunkt), ["2026-12-09T16:14:00.000Z"]);
  // gespeicherter Zeitpunkt bleibt unangetastet
  assert.equal(findeUnterschrift(d1, "schluss_kunde", null)!.zeitpunkt, "2026-12-11T16:14:00.000Z");

  assert.match(quelle("lib/abnahme/pdf/protokoll.ts"), /formatDatumZeit\(unterschriftDatum\(doc, u\), doc\.sprache\)/);
  assert.doesNotMatch(quelle("components/abnahme/begehung/AbschlussView.tsx"), /abn-sig-zeit/);
});

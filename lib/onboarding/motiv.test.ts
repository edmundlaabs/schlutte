import { test } from "node:test";
import assert from "node:assert/strict";
import { APPS } from "../apps.ts";
import { onboardingFuer } from "./index.ts";
import { motivFuer } from "./motiv.ts";

const alle = onboardingFuer({ bereiche: ["buero", "vertrieb", "werkstatt", "montage"], apps: APPS.map((a) => a.key) }).flatMap((k) => k.folien);
const motiv = (titel: string) => {
  const f = alle.find((x) => x.titel === titel);
  assert.ok(f, titel);
  return motivFuer(f);
};

test("Motive passen zum Thema", () => {
  assert.equal(motiv("Arbeitszeit und Pünktlichkeit"), "uhr");
  assert.equal(motiv("Urlaub und Krankmeldung"), "kalender");
  assert.equal(motiv("Ordnung und Sauberkeit"), "ordnung");
  assert.equal(motiv("Firmeneigentum"), "schloss");
  assert.equal(motiv("Streben nach Perfektion"), "diamant");
  assert.equal(motiv("Kontrolle"), "lupe");
  assert.equal(motiv("Konstruktion"), "zeichnung");
  assert.equal(motiv("CNC-Bearbeitung"), "zahnrad");
  assert.equal(motiv("Oberfläche und Lackierbereich"), "oberflaeche");
  assert.equal(motiv("Platzieren und sichern"), "palette");
  assert.equal(motiv("KFZ-Flotte"), "auto");
  assert.equal(motiv("Montage"), "werkzeug");
  assert.equal(motiv("Gerda"), "gerda");
  assert.equal(motiv("Los geht's"), "rakete");
  assert.equal(motiv("Alles gelesen?"), "haken");
});

test("Jede Folie ab Grundregeln bekommt ein Motiv, möglichst abwechslungsreich", () => {
  const ab = alle.filter((f) => f.art !== "spirit" && f.art !== "philosophie");
  const arten = new Set(ab.map(motivFuer));
  assert.ok(arten.size >= 18, `nur ${arten.size} verschiedene Motive`);
});

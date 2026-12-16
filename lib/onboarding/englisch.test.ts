import { test } from "node:test";
import assert from "node:assert/strict";
import { APPS } from "../apps.ts";
import { EN_TEXTE, kapitelInSprache, texteVon } from "./englisch.ts";
import { kontoAbschnitte, onboardingFuer } from "./index.ts";

const alles = onboardingFuer({ bereiche: ["buero", "vertrieb", "werkstatt", "montage"], apps: APPS.map((a) => a.key) });

test("Englisch: jeder Text aller Folien und Kapitel ist übersetzt", () => {
  const fehlend = [...new Set([...alles.map((k) => k.titel), ...texteVon(alles.map((k) => k.folien))])].filter((t) => !(t in EN_TEXTE));
  assert.deepEqual(fehlend, []);
});

test("Englisch: gleiche Struktur, Kennungen bleiben, Texte wechseln", () => {
  const en = kapitelInSprache(alles, "en");
  assert.deepEqual(en.map((k) => [k.id, k.folien.length]), alles.map((k) => [k.id, k.folien.length]));
  en.forEach((k, ki) => k.folien.forEach((f, fi) => assert.equal(f.art, alles[ki].folien[fi].art)));
  assert.equal(en[0].titel, "For everyone");
  assert.equal(en[0].folien[1].titel, "Interior specialists");
  const philo = en[0].folien[1];
  assert.ok(philo.art === "philosophie" && philo.motiv === "interior");
});

test("Deutsch bleibt unverändert", () => {
  assert.equal(kapitelInSprache(alles, "de"), alles);
});

test("Englische Anführungszeichen, keine deutschen", () => {
  for (const en of Object.values(EN_TEXTE)) assert.ok(!en.includes("„"), en);
});

test("Englisch: Abschnittstitel im Konto sind übersetzt", () => {
  const a = kontoAbschnitte({ bereiche: [], apps: APPS.map((x) => x.key), alleBereiche: true });
  const fehlend = a.map((x) => x.titel).filter((t) => !(t in EN_TEXTE));
  assert.deepEqual(fehlend, []);
});

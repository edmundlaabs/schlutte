import { test } from "node:test";
import assert from "node:assert/strict";
import { APPS, isNavItemActive } from "./apps.ts";

const nav = APPS.find((a) => a.key === "abnahme")!.nav!;
const item = (label: string) => nav.find((i) => i.label === label)!;

test("Regiebericht-Tab: aktiv bei /abnahme/begehung?neu=regie, Begehung-Tab dann nicht", () => {
  assert.equal(isNavItemActive(item("Regiebericht"), "/abnahme/begehung", "?neu=regie"), true);
  assert.equal(isNavItemActive(item("Begehung"), "/abnahme/begehung", "?neu=regie"), false);
});

test("Begehung-Tab bleibt bei /abnahme/begehung (auch mit ?id=) aktiv, Regiebericht nicht", () => {
  assert.equal(isNavItemActive(item("Begehung"), "/abnahme/begehung", ""), true);
  assert.equal(isNavItemActive(item("Begehung"), "/abnahme/begehung", "?id=abc"), true);
  assert.equal(isNavItemActive(item("Regiebericht"), "/abnahme/begehung", "?id=abc"), false);
});

test("Ablage und Regie-Ansicht unverändert", () => {
  assert.equal(isNavItemActive(item("Ablage"), "/abnahme", ""), true);
  assert.equal(isNavItemActive(item("Ablage"), "/abnahme/protokoll/x", ""), true);
  assert.equal(isNavItemActive(item("Regiebericht"), "/abnahme/regie/ansicht/x", ""), true);
});

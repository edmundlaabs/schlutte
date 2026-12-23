import { test } from "node:test";
import assert from "node:assert/strict";
import { APPS, GRANTABLE_APP_KEYS, appsByGroup, isNavItemActive } from "./apps.ts";
import { REGIE_AKTIV } from "./abnahme/regie-aktiv.ts";

const nav = APPS.find((a) => a.key === "abnahme")!.nav!;
const item = (label: string) => nav.find((i) => i.label === label)!;

test("Regiebericht eingeblendet (1.18.0): Menüpunkt vorhanden", () => {
  assert.equal(REGIE_AKTIV, true);
  assert.equal(nav.some((i) => i.label === "Regiebericht"), true);
});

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
  // Regie-Ansicht gehört zur Ablage (Direktlink bleibt auch bei REGIE_AKTIV = false erreichbar).
  assert.equal(isNavItemActive(item("Ablage"), "/abnahme/regie/ansicht/x", ""), true);
  assert.equal(isNavItemActive(item("Regiebericht"), "/abnahme/regie/ansicht/x", ""), true);
});

test("Wochenplanung: freischaltbar, aber noch nicht live", () => {
  const app = APPS.find((a) => a.key === "wochenplanung")!;
  assert.equal(app.live, false);
  assert.equal(GRANTABLE_APP_KEYS.includes("wochenplanung"), true);
});

test("Wochenplanung: Kachel vorab nur für CEO/Admin anklickbar", () => {
  const offen = (admin: boolean) => appsByGroup(["wochenplanung"], admin)[0].apps[0].live;
  assert.equal(offen(true), true);
  assert.equal(offen(false), false);
});

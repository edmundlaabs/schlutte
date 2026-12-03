import test from "node:test";
import assert from "node:assert/strict";
import { ermittleEmpfaenger, type MitarbeiterZeile } from "./empfaenger.ts";
import { emailGeteiltMit, normalisiereEmail } from "../auth/email-geteilt.ts";

const m = (id: string, name: string, email: string | null, is_active = true): MitarbeiterZeile => ({ id, name, email, is_active });

test("aktive mit eigener, gültiger Adresse; Rest mit Grund", () => {
  const { empfaenger, ausgeschlossen } = ermittleEmpfaenger([
    m("1", "Anna Maria Muster", "anna@grabner.design"),
    m("2", "Bernd Inaktiv", "bernd@grabner.design", false),
    m("3", "Carl Kaputt", "carl@"),
    m("4", "Dora Ohne", null),
    m("5", "Emil Werkstatt", "werkstatt@grabner.design"),
    m("6", "Fritz Werkstatt", " Werkstatt@Grabner.design "),
    m("7", "Gerd Login", "gb@mitarbeiter.schlutte.example.com"),
    m("8", "Hans", "hans@grabner.design"),
  ]);
  assert.deepEqual(empfaenger.map((e) => [e.employeeId, e.vorname, e.email]), [
    ["1", "Anna Maria", "anna@grabner.design"],
    ["8", "Hans", "hans@grabner.design"],
  ]);
  const grund = Object.fromEntries(ausgeschlossen.map((a) => [a.employeeId, a.grund]));
  assert.deepEqual(grund, { "3": "ungültige Adresse", "4": "keine E-Mail", "5": "geteilte Adresse", "6": "geteilte Adresse", "7": "nur Login-Adresse" });
  assert.ok(!("2" in grund), "inaktive erscheinen gar nicht");
});

test("geteilte Adresse nur unter aktiven: Adresse eines Inaktiven blockiert nicht", () => {
  const { empfaenger } = ermittleEmpfaenger([m("1", "Neu Mann", "posten@grabner.design"), m("2", "Alt Mann", "POSTEN@grabner.design", false)]);
  assert.deepEqual(empfaenger.map((e) => e.employeeId), ["1"]);
});

test("gemeinsame Regel mit emailSharedWithOthers", () => {
  const rows = [{ id: "a", email: "x@y.de", is_active: true }, { id: "b", email: " X@Y.DE", is_active: false }];
  assert.equal(normalisiereEmail(" X@Y.de "), "x@y.de");
  assert.equal(emailGeteiltMit("x@y.de", "a", rows, false), true);
  assert.equal(emailGeteiltMit("x@y.de", "a", rows, true), false);
  assert.equal(emailGeteiltMit("", "a", rows, false), false);
});

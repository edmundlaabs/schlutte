import { test } from "node:test";
import assert from "node:assert/strict";
import { hatGeburtstag, istGleichePerson, istJahrestag } from "./geburtstag.ts";

test("istGleichePerson: Vorname, Rufname, voller Name", () => {
  assert.ok(istGleichePerson("Anna Muster", "Anna"));
  assert.ok(istGleichePerson("Manfred Muster", " manni "));
  assert.ok(istGleichePerson("Anna Muster", "Anna Muster"));
  assert.ok(!istGleichePerson("Anna Muster", "Anna Beispiel"));
  assert.ok(!istGleichePerson("Annabel Muster", "Anna"));
  assert.ok(!istGleichePerson("", ""));
});

test("istJahrestag: Tag und Monat zählen, 29.02. sonst am 01.03.", () => {
  assert.ok(istJahrestag("1990-12-23", "2026-12-23"));
  assert.ok(!istJahrestag("1990-12-23", "2026-12-24"));
  assert.ok(istJahrestag("1992-02-29", "2028-02-29"));
  assert.ok(!istJahrestag("1992-02-29", "2028-03-01"));
  assert.ok(istJahrestag("1992-02-29", "2027-03-01"));
});

test("hatGeburtstag: nur die eigene Person, nicht die Kollegen", () => {
  const liste = [{ text: "Tobi", dateISO: "1990-12-23" }, { text: "Anna", dateISO: "1991-05-01" }];
  assert.ok(hatGeburtstag("Tobias Muster", liste, "2026-12-23"));
  assert.ok(!hatGeburtstag("Anna Muster", liste, "2026-12-23"));
  assert.ok(!hatGeburtstag(null, liste, "2026-12-23"));
});

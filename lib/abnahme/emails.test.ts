import test from "node:test";
import assert from "node:assert/strict";
import { fuegeEmailHinzu, gueltigeEmails, istGueltigeEmail, joinEmails, parseEmails } from "./emails.ts";

test("parseEmails: Trennzeichen, Duplikate, Leerraum", () => {
  assert.deepEqual(parseEmails("a@x.de, b@y.de;  A@X.de\nc@z.de"), ["a@x.de", "b@y.de", "c@z.de"]);
  assert.deepEqual(parseEmails(""), []);
  assert.deepEqual(parseEmails(null), []);
});

test("Eine Altadresse bleibt unverändert gültig", () => {
  assert.deepEqual(gueltigeEmails("kunde@firma.de"), ["kunde@firma.de"]);
  assert.equal(joinEmails(["kunde@firma.de"]), "kunde@firma.de");
});

test("Format-Validierung", () => {
  assert.equal(istGueltigeEmail("a@b.de"), true);
  for (const x of ["a@b", "a b@c.de", "@c.de", "a@.de", "abc"]) assert.equal(istGueltigeEmail(x), false, x);
  assert.deepEqual(gueltigeEmails("ok@x.de, kaputt, auch@y.de"), ["ok@x.de", "auch@y.de"]);
});

test("Hinzufügen: gültig, doppelt, ungültig", () => {
  assert.deepEqual(fuegeEmailHinzu(["a@x.de"], "b@y.de"), { liste: ["a@x.de", "b@y.de"] });
  assert.deepEqual(fuegeEmailHinzu(["a@x.de"], "A@x.de"), { liste: ["a@x.de"] });
  assert.ok("fehler" in fuegeEmailHinzu([], "nix"));
  assert.ok("fehler" in fuegeEmailHinzu([], "  "));
});

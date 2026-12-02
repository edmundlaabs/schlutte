import test from "node:test";
import assert from "node:assert/strict";
import { attributeFuerFeld } from "./eingabe.ts";

test("Freitext: Autokorrektur aus, Satzanfang groß", () => {
  assert.deepEqual(attributeFuerFeld("textarea", null), { autocorrect: "off", autocapitalize: "sentences", spellcheck: "false", autocomplete: "off" });
  assert.equal(attributeFuerFeld("input", "text")?.autocapitalize, "sentences");
  assert.equal(attributeFuerFeld("input", null)?.autocorrect, "off");
});

test("E-Mail und Telefon: keine Großschreibung", () => {
  assert.equal(attributeFuerFeld("input", "email")?.autocapitalize, "none");
  assert.equal(attributeFuerFeld("input", "tel")?.autocapitalize, "none");
});

test("Checkbox, Datei, Datum und Select bleiben unberührt", () => {
  for (const t of ["checkbox", "radio", "file", "date", "number"]) assert.equal(attributeFuerFeld("input", t), null);
  assert.equal(attributeFuerFeld("select", null), null);
});

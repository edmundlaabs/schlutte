import test from "node:test";
import assert from "node:assert/strict";
import { baueUpdateMail, inhaltAlsText, pruefeInhalt, updateLink, type UpdateMailInhalt } from "./mail.ts";

const i: UpdateMailInhalt = { betreff: "Schlutte – was ist neu (03.12.2026)", einleitung: "in der Schlutte hat sich Folgendes geändert:", punkte: ["Eins <b>", "Zwei"], absenderName: "Eddy Laabs" };

test("Aufbau der Mail: Anrede, Punkte, Link, Fragen, Absender", () => {
  const m = baueUpdateMail(i, { vorname: "Anna", basisUrl: "https://schlutte.example/" });
  assert.equal(m.subject, i.betreff);
  assert.equal(
    m.text,
    ["Hallo Anna,", "", i.einleitung, "", "• Eins <b>", "• Zwei", "", "In der Schlutte ansehen: https://schlutte.example/feedback#update-info", "", "Fragen? Einfach auf diese Mail antworten.", "Eddy Laabs", "", "--", "Diese Mail geht an alle Mitarbeiter von Grabner Design mit eigener E-Mail-Adresse."].join("\n")
  );
  assert.match(m.html, /Hallo Anna,/);
  assert.match(m.html, /Eins &lt;b&gt;/);
  assert.match(m.html, /href="https:\/\/schlutte.example\/feedback#update-info"/);
  assert.match(m.html, /In der Schlutte ansehen/);
  assert.match(m.html, /Eddy Laabs/);
});

test("ohne Vorname „Hallo,“; Testmail mit [TEST]", () => {
  const m = baueUpdateMail(i, { vorname: "  ", basisUrl: "https://x.de", test: true });
  assert.ok(m.text.startsWith("Hallo,\n"));
  assert.equal(m.subject, `[TEST] ${i.betreff}`);
});

test("Prüfung und gespeicherter Text", () => {
  assert.equal(pruefeInhalt(i), null);
  assert.match(pruefeInhalt({ ...i, punkte: [" "] }) ?? "", /keine Punkte/);
  assert.match(pruefeInhalt({ ...i, betreff: "" }) ?? "", /Betreff/);
  assert.ok(inhaltAlsText(i).startsWith("Hallo {Vorname},"));
  assert.equal(updateLink("https://a.de///"), "https://a.de/feedback#update-info");
});

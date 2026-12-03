import test from "node:test";
import assert from "node:assert/strict";
import { baueUpdateMail, gliedere, inhaltAlsText, pruefeInhalt, updateLink, type UpdateMailInhalt } from "./mail.ts";
import { punkteAusText } from "./entwurf.ts";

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

test("Abschnitte mit Überschrift in Text und HTML", () => {
  const g: UpdateMailInhalt = { ...i, punkte: ["# Abnahme", "Eins", "Zwei", "# Leer", "# Allgemein", "Drei"] };
  assert.deepEqual(gliedere(g.punkte), [{ titel: "Abnahme", punkte: ["Eins", "Zwei"] }, { titel: "Allgemein", punkte: ["Drei"] }]);
  const m = baueUpdateMail(g, { vorname: "Anna", basisUrl: "https://x.de" });
  assert.match(m.text, /\nAbnahme\n• Eins\n• Zwei\n\nAllgemein\n• Drei\n/);
  assert.match(m.html, />Abnahme</);
  assert.ok(m.html.indexOf(">Abnahme<") < m.html.indexOf("Eins") && m.html.indexOf("Zwei") < m.html.indexOf(">Allgemein<"));
  assert.doesNotMatch(m.html, />Leer</);
  // Nur Überschriften, keine Punkte → nicht sendbar
  assert.match(pruefeInhalt({ ...i, punkte: ["# Abnahme"] }) ?? "", /keine Punkte/);
});

test("Bearbeitete Überschrift landet exakt so in Mail und Verlauf", () => {
  const g: UpdateMailInhalt = { ...i, punkte: punkteAusText("# iPad-Tipps & Abnahme\nEins\n\n## Für alle\nZwei") };
  assert.deepEqual(g.punkte, ["# iPad-Tipps & Abnahme", "Eins", "# Für alle", "Zwei"]);
  const m = baueUpdateMail(g, { vorname: "Anna", basisUrl: "https://x.de" });
  assert.match(m.text, /\niPad-Tipps & Abnahme\n• Eins\n\nFür alle\n• Zwei\n/);
  assert.match(m.html, />iPad-Tipps &amp; Abnahme</);
  assert.match(m.html, />Für alle</);
  assert.doesNotMatch(m.html, /text-transform:uppercase/);
  // Verlauf (update_mailings.text) = dieselbe Textfassung
  assert.match(inhaltAlsText(g), /\niPad-Tipps & Abnahme\n• Eins\n\nFür alle\n• Zwei\n/);
});

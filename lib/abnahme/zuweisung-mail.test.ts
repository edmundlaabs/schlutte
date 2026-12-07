import test from "node:test";
import assert from "node:assert/strict";
import { baueZuweisungMail, bereinigeNotiz, NOTIZ_MAX, zuweisungAnrede, zuweisungBetreff, type ZuweisungMailEingabe } from "./zuweisung-mail.ts";
import { wendeUmleitungAn } from "../mail/send.ts";

const basis: ZuweisungMailEingabe = {
  kunde: "Familie Muster", projekt: "Küche EG", kommission: "260150", notiz: "Bitte OG prüfen",
  empfaengerName: "Anna Maria Beispiel", vonName: "Eddy Laabs",
  link: "https://intern.grabner.design/abnahme/protokoll/abc", basisUrl: "https://intern.grabner.design", mitAntwort: true,
};

test("Betreff: mit Projekt, ohne Projekt (Kommission), ohne beides", () => {
  assert.equal(zuweisungBetreff(basis), "Abnahmeprotokoll vorbereitet – Familie Muster, Küche EG");
  assert.equal(zuweisungBetreff({ ...basis, projekt: " " }), "Abnahmeprotokoll vorbereitet – Familie Muster, Kommission 260150");
  assert.equal(zuweisungBetreff({ ...basis, projekt: null, kommission: "" }), "Abnahmeprotokoll vorbereitet – Familie Muster");
});

test("Betreff: TEST-Präfix kommt aus send.ts bei MAIL_REDIRECT_TO", () => {
  const z = wendeUmleitungAn({ to: "anna@grabner.design", subject: zuweisungBetreff(basis) }, "test@grabner.design");
  assert.equal(z.to, "test@grabner.design");
  assert.equal(z.subject, "[TEST → anna@grabner.design] Abnahmeprotokoll vorbereitet – Familie Muster, Küche EG");
});

test("Anrede: Vorname (Doppelvorname bleibt), fehlender Name → „Hallo,“", () => {
  assert.equal(zuweisungAnrede("Anna Maria Beispiel"), "Hallo Anna Maria,");
  assert.equal(zuweisungAnrede(""), "Hallo,");
  assert.equal(zuweisungAnrede(null), "Hallo,");
  assert.equal(baueZuweisungMail({ ...basis, empfaengerName: null }).text.split("\n")[0], "Hallo,");
});

test("Text: alle Zeilen, Link, Fragen, Name des Zuweisenden", () => {
  const { text } = baueZuweisungMail(basis);
  assert.match(text, /^Hallo Anna Maria,\n\nEddy Laabs hat dir ein Abnahmeprotokoll zugewiesen\.\n\nAbnahmeprotokoll vorbereitet:\nKunde: Familie Muster\nProjekt: Küche EG\nKommission: 260150\nNotiz: Bitte OG prüfen\n/);
  assert.ok(text.includes("Abnahmeprotokoll öffnen: https://intern.grabner.design/abnahme/protokoll/abc"));
  assert.ok(text.includes("Fragen? Einfach auf diese Mail antworten.\nEddy Laabs"));
});

test("Leere Zeilen fehlen ganz (keine Platzhalter)", () => {
  const { text, html } = baueZuweisungMail({ ...basis, projekt: "", kommission: null, notiz: "   " });
  assert.ok(!/Projekt:|Kommission:|Notiz:/.test(text));
  assert.ok(!text.includes("—"));
  assert.ok(!/Projekt:|Kommission:|Notiz:/.test(html));
});

test("Notiz: befüllt in Text und HTML, gekürzt auf 500 Zeichen", () => {
  assert.equal(bereinigeNotiz("  x  "), "x");
  assert.equal(bereinigeNotiz(""), null);
  assert.equal(bereinigeNotiz("a".repeat(600))!.length, NOTIZ_MAX);
  assert.ok(baueZuweisungMail(basis).html.includes("Bitte OG prüfen"));
});

test("HTML: Kunde, Projekt und Notiz werden escaped", () => {
  const { html } = baueZuweisungMail({ ...basis, kunde: `<script>alert(1)</script>`, projekt: `Bad & "Küche"`, notiz: "<b>fett</b>" });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("Bad &amp; &quot;Küche&quot;"));
  assert.ok(html.includes("&lt;b&gt;fett&lt;/b&gt;"));
  assert.ok(html.includes('href="https://intern.grabner.design/abnahme/protokoll/abc"'));
  assert.ok(html.includes("Abnahmeprotokoll öffnen"));
});

test("Ohne Reply-To kein „antworten“-Satz", () => {
  const m = baueZuweisungMail({ ...basis, mitAntwort: false });
  assert.ok(!m.text.includes("antworten"));
  assert.ok(!m.html.includes("antworten"));
});

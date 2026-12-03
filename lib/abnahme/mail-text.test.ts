import test from "node:test";
import assert from "node:assert/strict";
import { abnahmeBetreff, abnahmeMail, anredeNameVon, ANTWORT_STANDARD, ORIGINALE_DOWNLOAD, TELEFON_GRABNER, type AbnahmeMailEingabe } from "./mail-text.ts";
import { wendeUmleitungAn } from "../mail/send.ts";

const basis: AbnahmeMailEingabe = {
  sprache: "de", teilabnahme: false, projekt: "Küche EG", kommission: "250148", kunde: "Familie Muster", datum: "2026-12-03",
  anredeName: "Erika Muster", absender: { name: "Max Beispiel", email: "max@grabner.design" },
  link: "https://schlutte.vercel.app/p/" + "A".repeat(32),
};

test("Betreff: Projekt, Kommission, nur Kunde; Teilabnahme; Englisch", () => {
  assert.equal(abnahmeBetreff(basis), "Ihr Abnahmeprotokoll – Küche EG, 03.12.2026");
  assert.equal(abnahmeBetreff({ ...basis, teilabnahme: true }), "Ihr Teilabnahmeprotokoll – Küche EG, 03.12.2026");
  assert.equal(abnahmeBetreff({ ...basis, projekt: "" }), "Ihr Abnahmeprotokoll – Kommission 250148, 03.12.2026");
  assert.equal(abnahmeBetreff({ ...basis, projekt: null, kommission: " " }), "Ihr Abnahmeprotokoll – Familie Muster, 03.12.2026");
  assert.equal(abnahmeBetreff({ ...basis, sprache: "en" }), "Your acceptance report – Küche EG, 3 Dec 2026");
  assert.equal(abnahmeBetreff({ ...basis, sprache: "en", teilabnahme: true, projekt: "" }), "Your partial acceptance report – Commission 250148, 3 Dec 2026");
});

test("Testschutz: [TEST → …] steht weiter vor dem neuen Betreff", () => {
  const r = wendeUmleitungAn({ to: "kunde@example.com", subject: abnahmeBetreff(basis) }, "test@example.org");
  assert.equal(r.subject, "[TEST → kunde@example.com] Ihr Abnahmeprotokoll – Küche EG, 03.12.2026");
});

test("Text DE: Dank, PDF, Fotos ohne „herunterladen“ (kein Original-Download auf /p/), Kontakt, Antworten an Mitarbeiter", () => {
  assert.equal(ORIGINALE_DOWNLOAD, false);
  const m = abnahmeMail(basis);
  assert.equal(m.anrede, "Guten Tag Erika Muster,");
  assert.equal(m.absaetze[0], "vielen Dank für die gemeinsame Abnahme am 03.12.2026. Wie besprochen erhalten Sie hiermit das unterzeichnete Protokoll als PDF. Die Fotos können Sie online in voller Auflösung ansehen.");
  assert.ok(!m.text.includes("herunterladen"));
  assert.equal(m.linkLabel, "Fotos in voller Auflösung ansehen");
  assert.equal(m.kontakt, "Bei Fragen erreichen Sie mich direkt: Max Beispiel · +49 (0) 76 26 / 977 21–0 · max@grabner.design");
  assert.equal(m.antwortHinweis, "Antworten auf diese E-Mail gehen an Max Beispiel.");
  assert.equal(m.replyTo, "max@grabner.design");
  assert.deepEqual(m.firma, ["Grabner Design GmbH", "Tüchlinger Weg 1, 79400 Kandern"]);
  // Offene Punkte und Nachträge stehen nie im Mailtext.
  assert.ok(!/Mangel|Mängel|Nachtrag|NT\d/.test(m.text));
});

test("Mit Original-Download: „ansehen und herunterladen“", () => {
  assert.match(abnahmeMail({ ...basis, downloadOriginale: true }).text, /ansehen und herunterladen\./);
  assert.match(abnahmeMail({ ...basis, sprache: "en", downloadOriginale: true }).text, /view and download the photos/);
});

test("Text EN", () => {
  const m = abnahmeMail({ ...basis, sprache: "en", teilabnahme: true });
  assert.equal(m.anrede, "Dear Erika Muster,");
  assert.match(m.absaetze[0], /^thank you for the joint partial acceptance inspection on 3 Dec 2026\. As discussed, please find the signed report attached as a PDF\. You can view the photos online in full resolution\.$/);
  assert.equal(m.linkLabel, "View photos in full resolution");
  assert.equal(m.kontakt, "If you have any questions, please contact me directly: Max Beispiel · +49 (0) 76 26 / 977 21–0 · max@grabner.design");
  assert.equal(m.antwortHinweis, "Replies to this email go to Max Beispiel.");
});

test("Fehlender Name: nur „Guten Tag,“ / „Hello,“ – keine geratene Anrede", () => {
  assert.equal(abnahmeMail({ ...basis, anredeName: null }).anrede, "Guten Tag,");
  assert.equal(abnahmeMail({ ...basis, anredeName: "  " }).anrede, "Guten Tag,");
  assert.equal(abnahmeMail({ ...basis, sprache: "en", anredeName: null }).anrede, "Hello,");
  assert.ok(!/Herr|Frau/.test(abnahmeMail({ ...basis, anredeName: null }).text));
});

test("Anrede-Name: Teilnehmer mit Rolle Kunde, sonst Kundenname", () => {
  assert.equal(anredeNameVon([{ name: "Bauleiter X", rolle: "Bauherr" }, { name: "Erika Muster", rolle: "Kunde" }], "Muster GmbH"), "Erika Muster");
  assert.equal(anredeNameVon([{ name: "Anna", rolle: "customer" }], "K"), "Anna");
  assert.equal(anredeNameVon([{ name: "Bauleiter X", rolle: "Bauherr" }], "Muster GmbH"), "Muster GmbH");
  assert.equal(anredeNameVon([], " "), null);
});

test("Telefon: immer die Zentrale von Grabner Design", () => {
  assert.equal(TELEFON_GRABNER, "+49 (0) 76 26 / 977 21–0");
  assert.ok(abnahmeMail(basis).text.includes(TELEFON_GRABNER));
  assert.ok(abnahmeMail({ ...basis, absender: null }).text.includes(TELEFON_GRABNER));
});

test("Mitarbeiter ohne E-Mail: Reply-To info@, Hinweis nennt Grabner Design", () => {
  const m = abnahmeMail({ ...basis, absender: { name: "Max Beispiel", email: "kaputt" } });
  assert.equal(m.replyTo, ANTWORT_STANDARD);
  assert.equal(m.kontakt, "Bei Fragen erreichen Sie mich direkt: Max Beispiel · +49 (0) 76 26 / 977 21–0 · info@grabner.design");
  assert.equal(m.antwortHinweis, "Antworten auf diese E-Mail gehen an Grabner Design (info@grabner.design).");
  const ohne = abnahmeMail({ ...basis, absender: null });
  assert.equal(ohne.kontakt, "Bei Fragen erreichen Sie uns: +49 (0) 76 26 / 977 21–0 · info@grabner.design");
});

test("Ohne Link: kein Foto-Satz; über 10 MB: PDF über den Link", () => {
  const ohne = abnahmeMail({ ...basis, link: null });
  assert.ok(!ohne.text.includes("Fotos"));
  assert.ok(!ohne.text.includes("http"));
  const gross = abnahmeMail({ ...basis, ohneAnhang: true });
  assert.match(gross.absaetze[0], /über den Link unten/);
});

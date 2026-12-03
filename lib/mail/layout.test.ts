import test from "node:test";
import assert from "node:assert/strict";
import { baueMailHtml, esc } from "./layout.ts";

const basis = "https://schlutte.vercel.app";
const link = `${basis}/p/${"A".repeat(32)}`;

test("HTML mit Link: Button, Klartext-Link, Kontakt, Firmenblock, Antwort-Hinweis, Logo-PNG", () => {
  const h = baueMailHtml({
    sprache: "de", anrede: "Guten Tag,", absaetze: ["vielen Dank."], link, basisUrl: basis,
    kontakt: "Bei Fragen erreichen Sie mich direkt: Max Muster · max@grabner.design", fussnote: "Antworten auf diese E-Mail gehen an Max Muster.",
  });
  assert.match(h, /Fotos in voller Auflösung ansehen/);
  assert.equal(h.split(link).length - 1, 3); // href Button, href Klartext, Klartext
  assert.match(h, /Oder diesen Link kopieren:/);
  assert.match(h, /Bei Fragen erreichen Sie mich direkt: Max Muster/);
  assert.match(h, /Antworten auf diese E-Mail gehen an Max Muster\./);
  assert.ok(!/empfängt keine Antworten/.test(h), "alter Fuß ist ersetzt");
  assert.match(h, /Grabner Design GmbH/);
  assert.match(h, /Tüchlinger Weg 1, 79400 Kandern/);
  assert.match(h, /brand\/grabner-logo-mail\.png/);
  assert.match(h, /<table/);
});

test("HTML ohne Link (Regiebericht): gleiches Layout, kein Button", () => {
  const h = baueMailHtml({ sprache: "de", anrede: "Guten Tag,", absaetze: ["x"], link: null, basisUrl: basis, fussnote: "f" });
  assert.ok(!h.includes("Fotos in voller Auflösung"));
  assert.match(h, /Grabner Design GmbH/);
});

test("Englisch und Escaping", () => {
  const h = baueMailHtml({ sprache: "en", anrede: "Dear <b>Kunde</b> & Co,", absaetze: ["a \"b\""], link, basisUrl: basis, fussnote: "f" });
  assert.match(h, /View photos in full resolution/);
  assert.match(h, /Or copy this link:/);
  assert.ok(h.includes("Dear &lt;b&gt;Kunde&lt;/b&gt; &amp; Co,"));
  assert.ok(!h.includes("<b>Kunde"));
  assert.equal(esc(`<a href="x">'`), "&lt;a href=&quot;x&quot;&gt;&#39;");
});

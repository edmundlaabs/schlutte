import test from "node:test";
import assert from "node:assert/strict";
import type { ChangelogEntry } from "../changelog.ts";
import { CHANGELOG } from "../changelog.ts";
import { mailPunkteVon, punkteAlsText, punkteAusText, punkteFuer, standardAuswahl, standardBetreff, versionenFuerAuswahl } from "./entwurf.ts";

const e = (version: string, date: string, extra: Partial<ChangelogEntry> = {}): ChangelogEntry => ({ version, date, changes: ["technisch: Sync, Migration"], news: [], ...extra });

const LOG: ChangelogEntry[] = [
  e("1.13.0", "03.12.2026", { mail: ["Nachträge haben eine Nummer. So ist klar, welcher gemeint ist.", "Fotos am Prüfpunkt. So passt das Foto zum Mangel."] }),
  e("1.12.1", "03.12.2026", { mail: ["  Fotos am Prüfpunkt.   So passt das Foto zum Mangel. "], highlights: [{ title: "Nicht", text: "nehmen" }] }),
  e("1.12.0", "03.12.2026", { highlights: [{ title: "Kalender", text: "Feiertage oben rechts." }] }),
  e("1.11.6", "02.12.2026"),
  e("1.11.5", "02.12.2026", { mail: [] }),
  e("1.10.0", "01.12.2026", { mail: ["zu alt"] }),
];

test("Quelle: mail vor highlights, sonst ohne Mailtext, nie changes", () => {
  assert.deepEqual(mailPunkteVon(LOG[1]).quelle, "mail");
  assert.deepEqual(mailPunkteVon(LOG[2]), { quelle: "highlights", punkte: [{ bereich: "Allgemein", text: "Kalender: Feiertage oben rechts." }] });
  assert.deepEqual(mailPunkteVon(LOG[3]), { quelle: "ohneMailtext", punkte: [] });
  assert.deepEqual(mailPunkteVon(LOG[4]), { quelle: "keinPunkt", punkte: [] });
});

test("Auswahl ab 1.11.0, neueste zuerst", () => {
  const infos = versionenFuerAuswahl(LOG);
  assert.deepEqual(infos.map((i) => i.version), ["1.13.0", "1.12.1", "1.12.0", "1.11.6", "1.11.5"]);
});

test("Standard: alle Versionen seit dem letzten Versand zusammengefasst", () => {
  const infos = versionenFuerAuswahl(LOG);
  assert.deepEqual(standardAuswahl(infos, ["1.11.5", "1.11.6"]), ["1.13.0", "1.12.1", "1.12.0"]);
  assert.deepEqual(standardAuswahl(infos, ["1.13.0"]), []);
  // Noch nie versendet: nur der jüngste Tag
  assert.deepEqual(standardAuswahl(infos, []), ["1.13.0", "1.12.1", "1.12.0"]);
});

test("Mehrere Versionen in einer Mail, Dubletten nur einmal", () => {
  const infos = versionenFuerAuswahl(LOG);
  const p = punkteFuer(infos, ["1.13.0", "1.12.1", "1.12.0", "1.11.6"]);
  assert.deepEqual(p, [
    "Nachträge haben eine Nummer. So ist klar, welcher gemeint ist.",
    "Fotos am Prüfpunkt. So passt das Foto zum Mangel.",
    "Kalender: Feiertage oben rechts.",
  ]);
  assert.deepEqual(punkteFuer(infos, ["1.11.6"]), []);
});

test("Betreff mit deutschem Datum, Punkte aus dem Textfeld", () => {
  assert.equal(standardBetreff(new Date("2026-12-03T23:30:00Z")), "Schlutte – was ist neu (04.12.2026)");
  assert.deepEqual(punkteAusText("• Eins\n\n- Zwei\n  Drei  "), ["Eins", "Zwei", "Drei"]);
});

test("Echter Changelog: ab 1.11.0 hat jede Version mail oder bewusst keinen Punkt, ohne Technikbegriffe", () => {
  const verboten = /\b(sync\w*|migration|rls|popup|server|cache|version|bug)\b/i;
  for (const info of versionenFuerAuswahl(CHANGELOG)) {
    assert.ok(info.quelle === "mail" || info.quelle === "keinPunkt", `${info.version} ohne mail-Feld`);
    assert.ok(info.punkte.length <= 5, `${info.version}: höchstens 5 Punkte`);
    for (const p of info.punkte) assert.doesNotMatch(p.text, verboten, `${info.version}: „${p.text}“`);
  }
});

test("Gruppierung nach Bereich: Reihenfolge des ersten Auftretens, Allgemein zuletzt, Dubletten einmal", () => {
  const log: ChangelogEntry[] = [
    e("1.13.0", "03.12.2026", { mail: ["Kalender oben rechts.", { bereich: "Abnahme", text: "Nachträge mit Nummer." }] }),
    e("1.12.0", "03.12.2026", { mail: [{ bereich: "Urlaub", text: "Anträge per Klick." }, { bereich: "Abnahme", text: "  Nachträge mit   Nummer. " }, { bereich: "Abnahme", text: "Fotos am Prüfpunkt." }] }),
  ];
  const infos = versionenFuerAuswahl(log);
  const p = punkteFuer(infos, ["1.13.0", "1.12.0"]);
  assert.deepEqual(p, ["# Abnahme", "Nachträge mit Nummer.", "Fotos am Prüfpunkt.", "# Urlaub", "Anträge per Klick.", "# Allgemein", "Kalender oben rechts."]);
  assert.equal(punkteAlsText(p), "# Abnahme\nNachträge mit Nummer.\nFotos am Prüfpunkt.\n\n# Urlaub\nAnträge per Klick.\n\n# Allgemein\nKalender oben rechts.");
  // Textfeld wieder einlesen ergibt dieselben Punkte
  assert.deepEqual(punkteAusText(punkteAlsText(p)), p);
  // Nur „Allgemein“: keine Überschrift
  assert.deepEqual(punkteFuer(infos, []), []);
  assert.deepEqual(punkteFuer(versionenFuerAuswahl([e("1.13.0", "03.12.2026", { mail: ["Eins."] })]), ["1.13.0"]), ["Eins."]);
});

test("Überschriften im Textfeld: #, ## und Leerzeichen werden vereinheitlicht, leere # fallen weg", () => {
  assert.deepEqual(punkteAusText("##Abnahme\n• Eins\n#   \n  # Allgemein \n- Zwei"), ["# Abnahme", "Eins", "# Allgemein", "Zwei"]);
});

test("Echter Changelog: Abnahme-Punkte ab 1.11.1 haben den Bereich Abnahme", () => {
  const infos = versionenFuerAuswahl(CHANGELOG);
  const p = punkteFuer(infos, infos.map((i) => i.version));
  assert.ok(p.includes("# Abnahme"));
  assert.ok(p.includes("# Allgemein"));
  assert.ok(!p.some((z) => z.startsWith("Abnahme: ")), "„Abnahme:“ steht schon in der Überschrift");
});

test("Version abwählen: ihre Punkte gehen raus, Überschriften ohne Punkte entfallen", () => {
  const log: ChangelogEntry[] = [
    e("1.14.0", "03.12.2026", { mail: [] }),
    e("1.13.0", "03.12.2026", { mail: [{ bereich: "Abnahme", text: "Nachträge mit Nummer." }, "Kalender oben rechts."] }),
    e("1.12.0", "02.12.2026", { mail: [{ bereich: "Urlaub", text: "Anträge per Klick." }, { bereich: "Abnahme", text: "Fotos am Prüfpunkt." }] }),
    e("1.11.6", "01.12.2026", { mail: ["Alt."] }),
  ];
  const infos = versionenFuerAuswahl(log);
  // Letzter Versand 1.11.6 → alle Versionen danach in einer Mail
  const auswahl = standardAuswahl(infos, ["1.11.6"]);
  assert.deepEqual(auswahl, ["1.14.0", "1.13.0", "1.12.0"]);
  assert.deepEqual(punkteFuer(infos, auswahl), ["# Abnahme", "Nachträge mit Nummer.", "Fotos am Prüfpunkt.", "# Urlaub", "Anträge per Klick.", "# Allgemein", "Kalender oben rechts."]);
  // 1.12.0 abwählen: Urlaub-Überschrift entfällt, Abnahme bleibt mit dem verbliebenen Punkt
  assert.deepEqual(punkteFuer(infos, ["1.14.0", "1.13.0"]), ["# Abnahme", "Nachträge mit Nummer.", "# Allgemein", "Kalender oben rechts."]);
  // Nur 1.12.0: kein Allgemein-Abschnitt
  assert.deepEqual(punkteFuer(infos, ["1.12.0"]), ["# Urlaub", "Anträge per Klick.", "# Abnahme", "Fotos am Prüfpunkt."]);
  // Nur Version ohne Mailpunkte: leer
  assert.deepEqual(punkteFuer(infos, ["1.14.0"]), []);
});

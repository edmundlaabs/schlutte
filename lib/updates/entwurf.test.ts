import test from "node:test";
import assert from "node:assert/strict";
import type { ChangelogEntry } from "../changelog.ts";
import { CHANGELOG } from "../changelog.ts";
import { mailPunkteVon, punkteAusText, punkteFuer, standardAuswahl, standardBetreff, versionenFuerAuswahl } from "./entwurf.ts";

const e = (version: string, date: string, extra: Partial<ChangelogEntry> = {}): ChangelogEntry => ({ version, date, changes: ["technisch: Sync, Migration"], ...extra });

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
  assert.deepEqual(mailPunkteVon(LOG[2]), { quelle: "highlights", punkte: ["Kalender: Feiertage oben rechts."] });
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
    for (const p of info.punkte) assert.doesNotMatch(p, verboten, `${info.version}: „${p}“`);
  }
});

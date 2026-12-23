import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appsMitFolien,
  automatischeThemen,
  parseThemen,
  waehlbareThemen,
  kontoAbschnitte,
  mussZumOnboarding,
  neuerungenSeit,
  onboardingFuer,
  onboardingStatus,
  regelnBestaetigt,
} from "./index.ts";
import { BEREICH_KEYS, type Bestaetigung } from "./typen.ts";

const b = (teil: Bestaetigung["teil"], version: string): Bestaetigung => ({ teil, version, bestaetigt_at: "2026-12-15T08:00:00Z" });

test("onboardingFuer: Bereiche und Apps werden gefiltert", () => {
  const k = onboardingFuer({ bereiche: ["werkstatt", "montage"], apps: ["abnahme", "urlaub", "wochenplanung"] });
  assert.deepEqual(k.map((x) => x.id), ["alle", "bereich", "schlutte"]);
  const bereichText = JSON.stringify(k[1].folien);
  assert.ok(bereichText.includes("CNC-Bearbeitung") && bereichText.includes("KFZ-Flotte"));
  assert.ok(!bereichText.includes("Auftragsabwicklung") && !bereichText.includes("Strategischer Einkauf"));
  const schlutte = JSON.stringify(k[2].folien);
  assert.ok(schlutte.includes("App · Abnahme") && schlutte.includes("App · Urlaub"));
  assert.ok(!schlutte.includes("App · Auslagen"), "nicht freigeschaltete App erscheint");
  // Bestätigung am Ende von Kapitel 2, Abschluss am Ende von Kapitel 3
  assert.equal(k[1].folien.at(-1)?.art, "bestaetigung");
  assert.equal(k[0].folien.filter((f) => f.art === "bestaetigung").length, 0);
  assert.equal(k[2].folien.at(-1)?.art, "abschluss");
  assert.equal(k[0].folien[0].art, "spirit");
});

test("onboardingFuer: ohne Bereich entfällt Kapitel 2, Bestätigung an Kapitel 1", () => {
  const k = onboardingFuer({ bereiche: [], apps: [] });
  assert.deepEqual(k.map((x) => x.id), ["alle", "schlutte"]);
  assert.equal(k[0].folien.at(-1)?.art, "bestaetigung");
});

test("onboardingFuer ohne Pflicht: keine Bestätigung, kein Abschluss", () => {
  const k = onboardingFuer({ bereiche: ["buero"], apps: ["werkstatt"], pflicht: false });
  const arten = k.flatMap((x) => x.folien.map((f) => f.art));
  assert.ok(!arten.includes("bestaetigung") && !arten.includes("abschluss"));
});

test("appsMitFolien: nur live-Apps mit Folien, Register-Reihenfolge", () => {
  assert.deepEqual(appsMitFolien(["urlaub", "wochenplanung", "werkstatt"]), ["werkstatt", "urlaub"]);
});

test("kontoAbschnitte: eigene Bereiche, Admin/CEO alle", () => {
  const eigen = kontoAbschnitte({ bereiche: ["vertrieb"], apps: [] }).map((a) => a.id);
  assert.deepEqual(eigen, ["intro", "firma", "grundregeln", "bereich-vertrieb", "schlutte"]);
  const alle = kontoAbschnitte({ bereiche: [], apps: [], alleBereiche: true }).map((a) => a.id);
  for (const key of BEREICH_KEYS) assert.ok(alle.includes(`bereich-${key}`));
});

test("onboardingStatus: Mitarbeiter ohne Zeilen → pflicht", () => {
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: [] }), "pflicht");
  // Nur Regeln bestätigt, Kapitel 3 offen → weiterhin Pflicht
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: [b("regeln", "2026-12")], aktuelleVersion: "2026-12" }), "pflicht");
});

test("onboardingStatus: Admin und CEO → frei", () => {
  assert.equal(onboardingStatus({ role: "admin", freigeschaltet: true, bestaetigungen: [] }), "frei");
  assert.equal(onboardingStatus({ role: "ceo", freigeschaltet: true, bestaetigungen: [] }), "frei");
});

test("onboardingStatus: aktuelle Version abgeschlossen → frei", () => {
  const z = [b("regeln", "2026-12"), b("abschluss", "2026-12")];
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: z, aktuelleVersion: "2026-12" }), "frei");
});

test("onboardingStatus: ältere Regel-Version ohne Neuerung → neuerung, nach „Gesehen“ → frei", () => {
  const alt = [b("regeln", "2026-12"), b("abschluss", "2026-12")];
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: alt, aktuelleVersion: "2027-03" }), "neuerung");
  const gesehen = [...alt, b("neuerung", "2027-03")];
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: gesehen, aktuelleVersion: "2027-03" }), "frei");
  // „Gesehen“ einer früheren Neuerung reicht nicht für die nächste
  const frueher = [...alt, b("neuerung", "2027-01")];
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: true, bestaetigungen: frueher, aktuelleVersion: "2027-03" }), "neuerung");
  // Admin bekommt nie ein Neuerungs-Popup
  assert.equal(onboardingStatus({ role: "admin", freigeschaltet: true, bestaetigungen: alt, aktuelleVersion: "2027-03" }), "frei");
});

test("regelnBestaetigt und neuerungenSeit", () => {
  assert.equal(regelnBestaetigt([b("regeln", "2026-12")], "2026-12"), true);
  assert.equal(regelnBestaetigt([b("regeln", "2026-11")], "2026-12"), false);
  const liste = [
    { version: "2027-03", datum: "01.03.2027", punkte: ["c"] },
    { version: "2027-01", datum: "10.01.2027", punkte: ["b"] },
  ];
  assert.deepEqual(neuerungenSeit("2027-01", liste).map((n) => n.version), ["2027-03"]);
  assert.equal(neuerungenSeit("2026-12", liste).length, 2);
});

test("mussZumOnboarding: Sperre nur für Mitarbeiter mit Datensatz und verfügbarer Tabelle", () => {
  const basis = { role: "mitarbeiter" as const, hatMitarbeiter: true, verfuegbar: true, status: "pflicht" as const };
  assert.equal(mussZumOnboarding(basis), true);
  assert.equal(mussZumOnboarding({ ...basis, role: "admin" }), false);
  assert.equal(mussZumOnboarding({ ...basis, role: "ceo" }), false);
  assert.equal(mussZumOnboarding({ ...basis, hatMitarbeiter: false }), false);
  assert.equal(mussZumOnboarding({ ...basis, verfuegbar: false }), false, "Migration fehlt → niemand gesperrt");
  assert.equal(mussZumOnboarding({ ...basis, status: "neuerung" }), false);
  assert.equal(mussZumOnboarding({ ...basis, status: "frei" }), false);
});

test("adminOnboardingAnzeige: Chips und Hinweis „Bereich fehlt“", async () => {
  const { adminOnboardingAnzeige } = await import("./index.ts");
  const basis = { role: "mitarbeiter" as const, aktiv: true, freigeschaltet: true, bereiche: ["werkstatt" as const], verfuegbar: true, aktuelleVersion: "2026-12" };
  assert.deepEqual(adminOnboardingAnzeige({ ...basis, bestaetigungen: [] }), { chip: "offen", bereichFehlt: false });
  const fertig = adminOnboardingAnzeige({ ...basis, bestaetigungen: [b("regeln", "2026-12"), b("abschluss", "2026-12")] });
  assert.equal(fertig.chip, "abgeschlossen");
  assert.equal(fertig.abgeschlossenAm, "2026-12-15T08:00:00Z");
  assert.equal(adminOnboardingAnzeige({ ...basis, aktuelleVersion: "2027-01", bestaetigungen: [b("abschluss", "2026-12")] }).chip, "neuerung");
  assert.equal(adminOnboardingAnzeige({ ...basis, bereiche: [], bestaetigungen: [] }).bereichFehlt, true);
  assert.equal(adminOnboardingAnzeige({ ...basis, bereiche: [], aktiv: false, bestaetigungen: [] }).bereichFehlt, false);
  assert.equal(adminOnboardingAnzeige({ ...basis, bereiche: undefined, bestaetigungen: [] }).bereichFehlt, false, "Spalte fehlt → kein Hinweis");
  assert.deepEqual(adminOnboardingAnzeige({ ...basis, role: "admin", bereiche: [], bestaetigungen: [] }), { chip: null, bereichFehlt: false });
  assert.equal(adminOnboardingAnzeige({ ...basis, verfuegbar: false, bestaetigungen: [] }).chip, null);
});

test("Freischaltung: Mitarbeiter ohne Häkchen → aus (keine Sperre, kein Popup), Admin/CEO immer", async () => {
  const { hatOnboarding, adminOnboardingAnzeige } = await import("./index.ts");
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: false, bestaetigungen: [] }), "aus");
  assert.equal(onboardingStatus({ role: "mitarbeiter", freigeschaltet: false, bestaetigungen: [b("abschluss", "2026-12")], aktuelleVersion: "2027-03" }), "aus");
  assert.equal(onboardingStatus({ role: "admin", freigeschaltet: false, bestaetigungen: [] }), "frei");
  assert.equal(mussZumOnboarding({ role: "mitarbeiter", hatMitarbeiter: true, verfuegbar: true, status: "aus" }), false);
  assert.equal(hatOnboarding("mitarbeiter", false), false);
  assert.equal(hatOnboarding("mitarbeiter", undefined), false, "Spalte fehlt → aus");
  assert.equal(hatOnboarding("mitarbeiter", true), true);
  assert.equal(hatOnboarding("ceo", false), true);
  assert.equal(hatOnboarding("admin", undefined), true);
  const aus = adminOnboardingAnzeige({ role: "mitarbeiter", aktiv: true, freigeschaltet: false, bereiche: [], bestaetigungen: [], verfuegbar: true });
  assert.deepEqual(aus, { chip: "aus", bereichFehlt: false });
});

test("Themen: stabile, eindeutige IDs für Bereiche und Apps", () => {
  const ids = waehlbareThemen().map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["maschinen", "cnc", "montage", "kfz", "auftragsabwicklung", "app.abnahme"]) assert.ok(ids.includes(id), id);
});

test("parseThemen: unbekannte verwerfen, Reihenfolge des Registers, null = automatisch", () => {
  assert.equal(parseThemen(null), null);
  assert.deepEqual(parseThemen(["kfz", "gibtsnicht", "maschinen", "kfz"]), ["maschinen", "kfz"]);
  assert.deepEqual(parseThemen([]), []);
});

test("automatisch = Themen der Bereiche plus freigeschaltete Apps", () => {
  const t = automatischeThemen({ bereiche: ["montage"], apps: ["abnahme", "wochenplanung"] });
  assert.deepEqual(t, ["montage", "kfz", "app.abnahme"]);
});

test("onboardingFuer: eigene Themen ersetzen die Bereiche, Kapitel 1 bleibt gleich", () => {
  const auto = onboardingFuer({ bereiche: ["werkstatt"], apps: [] });
  const eigen = onboardingFuer({ bereiche: ["werkstatt"], apps: [], themen: ["cnc", "kfz", "app.abnahme"] });
  assert.deepEqual(eigen[0].folien, auto[0].folien);
  const bereichText = JSON.stringify(eigen[1].folien);
  assert.ok(bereichText.includes("CNC-Bearbeitung") && bereichText.includes("KFZ-Flotte"));
  assert.ok(!eigen[1].folien.some((f) => f.titel === "Bankraum"));
  assert.ok(JSON.stringify(eigen[2].folien).includes("Abnahmeprotokoll"));
});

test("onboardingFuer: leere eigene Auswahl → kein Kapitel „Mein Bereich“, Bestätigung an Kapitel 1", () => {
  const k = onboardingFuer({ bereiche: ["werkstatt"], apps: ["abnahme"], themen: [] });
  assert.deepEqual(k.map((x) => x.id), ["alle", "schlutte"]);
  assert.equal(k[0].folien.at(-1)?.art, "bestaetigung");
  assert.ok(!JSON.stringify(k[1].folien).includes("Abnahmeprotokoll"));
});

test("kontoAbschnitte: nur die eigenen Themen je Bereich", () => {
  const a = kontoAbschnitte({ bereiche: [], apps: [], themen: ["kfz"] });
  const montage = a.find((x) => x.id === "bereich-montage");
  assert.ok(montage);
  assert.equal(montage.beschreibung, "KFZ-Flotte");
  assert.ok(!a.some((x) => x.id === "bereich-werkstatt"));
});

import test from "node:test";
import assert from "node:assert/strict";
import { fuehreLaufAus, sendeErneut, versendeAn, vornameVon, type VersandDeps, type VersandPatch, type VersandZeile, type WochenEmpfaenger } from "./versand.ts";
import type { GerdaAufgabe } from "./wochenmail.ts";

const slot = new Date("2026-12-20T10:00:00Z"); // So 11:00 Berlin
const jetzt = new Date("2026-12-20T10:00:05Z");

function fakeDb(aufgaben: GerdaAufgabe[] = [{ id: "A", person: "Tobi", kunde: "K", kommissions_nummer: "1", priorisierung: 2, bezeichnung: "Aufgabe", deadline: "", erledigt: false, parent_id: null }]) {
  const zeilen = new Map<string, VersandZeile & VersandPatch & { id: string }>();
  const gesendet: { to: string; idempotencyKey: string; subject: string }[] = [];
  let n = 0;
  const deps: VersandDeps = {
    ladeAufgaben: async (p) => aufgaben.filter((a) => a.person === p),
    reserviere: async (z) => {
      if (z.ausloeser === "plan" && [...zeilen.values()].some((x) => x.ausloeser === "plan" && x.employee_id === z.employee_id && x.slot === z.slot)) return null;
      const id = `v${++n}`;
      zeilen.set(id, { ...z, id });
      return { id };
    },
    aktualisiere: async (id, patch) => {
      zeilen.set(id, { ...zeilen.get(id)!, ...patch });
    },
    sende: async (m) => {
      gesendet.push(m);
      return { ok: true, id: `r${gesendet.length}` };
    },
    absender: "Schlutte <schlutte@grabner.design>",
    resendKonfiguriert: true,
    basisUrl: "https://intern.grabner.design",
  };
  return { deps, zeilen, gesendet };
}

const tobias: WochenEmpfaenger = {
  employeeId: "M1", name: "Tobias Steinwendtner", email: "tobias@grabner.design", aktiv: true, gerdaPerson: "Tobi", gerdaZugriff: true,
  einstellung: { aktiv: true, wochentage: [7], stunde: 11 },
};

test("Lauf: fällige bekommen eine Mail, Doppellauf = eine Mail, Key je Mitarbeiter und Slot", async () => {
  const { deps, zeilen, gesendet } = fakeDb();
  const r1 = await fuehreLaufAus([tobias], { slot, jetzt, deps });
  const r2 = await fuehreLaufAus([tobias], { slot, jetzt, deps });
  assert.deepEqual(r1.ergebnisse, [{ employeeId: "M1", status: "gesendet" }]);
  assert.deepEqual(r2.ergebnisse, [{ employeeId: "M1", status: "schon_erledigt" }]);
  assert.equal(gesendet.length, 1);
  assert.equal(gesendet[0].idempotencyKey, "gerda/M1/2026-12-20T10:00:00.000Z");
  assert.equal(gesendet[0].subject, "Deine offenen Aufgaben – KW 51");
  const z = [...zeilen.values()][0];
  assert.equal(z.status, "gesendet");
  assert.equal(z.anzahl_aufgaben, 1);
  assert.match(z.text ?? "", /Hallo Tobias,/);
});

test("Lauf: aus, falscher Tag, ohne Gerda-Person/Zugriff, inaktiv → niemand", async () => {
  const { deps, gesendet } = fakeDb();
  const r = await fuehreLaufAus(
    [
      { ...tobias, einstellung: { ...tobias.einstellung, aktiv: false } },
      { ...tobias, employeeId: "M2", einstellung: { aktiv: true, wochentage: [1], stunde: 11 } },
      { ...tobias, employeeId: "M3", gerdaPerson: null },
      { ...tobias, employeeId: "M4", gerdaZugriff: false },
      { ...tobias, employeeId: "M5", aktiv: false },
    ],
    { slot, jetzt, deps }
  );
  assert.equal(r.faellig, 0);
  assert.equal(gesendet.length, 0);
});

test("leer → keine Mail, Historie „leer“; keine E-Mail → „keine_mail“; nicht konfiguriert; Fehler", async () => {
  const leer = fakeDb([]);
  assert.equal((await versendeAn(tobias, { ausloeser: "plan", slot, jetzt, vonId: null, deps: leer.deps }))?.status, "leer");
  assert.equal(leer.gesendet.length, 0);

  const ohne = fakeDb();
  assert.equal((await versendeAn({ ...tobias, email: "tb@mitarbeiter.schlutte.example.com" }, { ausloeser: "plan", slot, jetzt, vonId: null, deps: ohne.deps }))?.status, "keine_mail");
  assert.equal(ohne.gesendet.length, 0);

  const nk = fakeDb();
  nk.deps.absender = null;
  assert.equal((await versendeAn(tobias, { ausloeser: "plan", slot, jetzt, vonId: null, deps: nk.deps }))?.status, "nicht_konfiguriert");
  assert.equal(nk.gesendet.length, 0);

  const f = fakeDb();
  f.deps.sende = async () => ({ ok: false, error: "Resend antwortete mit 500." });
  const r = await versendeAn(tobias, { ausloeser: "plan", slot, jetzt, vonId: null, deps: f.deps });
  assert.equal(r?.status, "fehler");
  assert.equal([...f.zeilen.values()][0].fehler, "Resend antwortete mit 500.");
});

test("Jetzt senden: eigener Key, kein Slot-Konflikt mit dem Plan; Erneut senden: gleicher Inhalt", async () => {
  const { deps, zeilen, gesendet } = fakeDb();
  await versendeAn(tobias, { ausloeser: "plan", slot, jetzt, vonId: null, deps });
  const m = await versendeAn(tobias, { ausloeser: "manuell", slot, jetzt, vonId: "ADMIN", deps });
  assert.equal(m?.status, "gesendet");
  assert.equal(gesendet[1].idempotencyKey, `gerda/manuell/${m!.id}`);
  const alt = zeilen.get(m!.id)!;
  const e = await sendeErneut({ ...alt, id: m!.id, anzahl_aufgaben: alt.anzahl_aufgaben }, { email: "neu@grabner.design" }, { jetzt, vonId: "ADMIN", deps });
  assert.equal(e.status, "gesendet");
  assert.equal(gesendet[2].to, "neu@grabner.design");
  assert.equal(gesendet[2].subject, alt.betreff);
  assert.equal(zeilen.get(e.id)!.erneut_von, m!.id);
  assert.equal(zeilen.get(e.id)!.ausloeser, "erneut");
});

test("Vorname wie in den Update-Mails", () => {
  assert.equal(vornameVon("Anna Maria Muster"), "Anna Maria");
  assert.equal(vornameVon("Kay"), "Kay");
});

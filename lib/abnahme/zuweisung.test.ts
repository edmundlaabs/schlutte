import test from "node:test";
import assert from "node:assert/strict";
import {
  datumBerlin, mailStatusText, MELDUNG, mitarbeiterFuerSync, sendeErneut, weiseZu, zuweisungAnzeige,
  type ProtokollKopf, type ZielMitarbeiter, type ZuweisungDeps, type ZuweisungZeile,
} from "./zuweisung.ts";
import type { MailInput, MailResult } from "../mail/send.ts";

const MA: Record<string, ZielMitarbeiter> = {
  ich: { id: "ich", name: "Eddy Laabs", email: "eddy@grabner.design", abnahmeZugriff: true },
  anna: { id: "anna", name: "Anna Beispiel", email: "anna@grabner.design", abnahmeZugriff: true },
  ohneMail: { id: "ohneMail", name: "Otto Ohne", email: null, abnahmeZugriff: true },
  ohneZugriff: { id: "ohneZugriff", name: "Zora Zu", email: "zora@grabner.design", abnahmeZugriff: false },
};

function welt(opt: { status?: string; mitarbeiterId?: string | null; absender?: string | null; resend?: boolean; tabelle?: boolean; mail?: MailResult; vonEmail?: string | null } = {}) {
  const protokoll: ProtokollKopf = { id: "p1", status: opt.status ?? "bereit", rev: 4, kunde: "Muster", projekt: "Küche", kommissionNr: "260150", mitarbeiterId: opt.mitarbeiterId ?? null };
  const zeilen: ZuweisungZeile[] = [];
  const mails: MailInput[] = [];
  const gespeichert: { id: string; rev: number }[] = [];
  const logs: string[] = [];
  const d: ZuweisungDeps = {
    ladeProtokoll: async (id) => (id === protokoll.id ? protokoll : null),
    ladeMitarbeiter: async (id) => MA[id] ?? null,
    speichereZuweisung: async (p, m) => { gespeichert.push({ id: m.id, rev: p.rev + 1 }); protokoll.mitarbeiterId = m.id; return null; },
    tabelleBereit: async () => opt.tabelle ?? true,
    letzteNotiz: async () => [...zeilen].reverse()[0]?.notiz ?? null,
    protokolliere: async (z) => { zeilen.push(z); return null; },
    sende: async (m) => { mails.push(m); return opt.mail ?? { ok: true, id: "re_1" }; },
    absender: opt.absender === undefined ? "Schlutte <schlutte@grabner.design>" : opt.absender,
    resendKonfiguriert: opt.resend ?? true,
    von: { id: "ich", name: "Eddy Laabs", email: opt.vonEmail === undefined ? "eddy@grabner.design" : opt.vonEmail },
    link: (id) => `https://intern.grabner.design/abnahme/protokoll/${id}`,
    basisUrl: "https://intern.grabner.design",
    log: (m) => logs.push(m),
  };
  return { d, protokoll, zeilen, mails, gespeichert, logs };
}

test("Zuweisen an andere Person: speichern (rev + 1), Mail mit Absender, Reply-To, Link; Zeile „gesendet“", async () => {
  const w = welt();
  const r = await weiseZu({ protokollId: "p1", employeeId: "anna", notiz: " Bitte OG " }, w.d);
  assert.ok(r.ok);
  assert.deepEqual(w.gespeichert, [{ id: "anna", rev: 5 }]);
  assert.equal(w.mails.length, 1);
  assert.equal(w.mails[0].to, "anna@grabner.design");
  assert.equal(w.mails[0].from, "Schlutte <schlutte@grabner.design>");
  assert.equal(w.mails[0].replyTo, "eddy@grabner.design");
  assert.ok(w.mails[0].text.includes("https://intern.grabner.design/abnahme/protokoll/p1"));
  assert.ok(w.mails[0].text.includes("Notiz: Bitte OG"));
  assert.equal(w.zeilen[0].mail_status, "gesendet");
  assert.equal(w.zeilen[0].resend_id, "re_1");
  assert.equal(w.zeilen[0].notiz, "Bitte OG");
  assert.equal(w.zeilen[0].erneut, false);
  assert.equal(r.ok && r.data.art, "ok");
});

test("Ohne eigene E-Mail: kein Reply-To", async () => {
  const w = welt({ vonEmail: null });
  await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
  assert.equal("replyTo" in w.mails[0], false);
});

test("Umleitung wird in der Zeile und in der Meldung vermerkt", async () => {
  const w = welt({ mail: { ok: true, id: "re_2", umgeleitetAn: "test@grabner.design" } });
  const r = await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
  assert.equal(w.zeilen[0].umgeleitet_an, "test@grabner.design");
  assert.ok(r.ok && r.data.meldung.includes("umgeleitet an test@grabner.design"));
});

test("Selbstzuweisung: gespeichert, keine Mail, Status „selbst“", async () => {
  const w = welt();
  const r = await weiseZu({ protokollId: "p1", employeeId: "ich" }, w.d);
  assert.ok(r.ok);
  assert.equal(w.gespeichert.length, 1);
  assert.equal(w.mails.length, 0);
  assert.equal(w.zeilen[0].mail_status, "selbst");
  assert.equal(r.ok && r.data.meldung, MELDUNG.selbst);
});

test("Ohne E-Mail: gespeichert, keine Mail, „keine_mail“ + Hinweis", async () => {
  const w = welt();
  const r = await weiseZu({ protokollId: "p1", employeeId: "ohneMail" }, w.d);
  assert.equal(w.gespeichert.length, 1);
  assert.equal(w.mails.length, 0);
  assert.equal(w.zeilen[0].mail_status, "keine_mail");
  assert.equal(r.ok && r.data.meldung, "Gespeichert, keine Mail – keine E-Mail hinterlegt.");
  assert.equal(r.ok && r.data.art, "hinweis");
});

test("Ohne App-Zugriff: Zuweisung nicht blockiert, keine Mail, Hinweis", async () => {
  const w = welt();
  const r = await weiseZu({ protokollId: "p1", employeeId: "ohneZugriff" }, w.d);
  assert.equal(w.gespeichert.length, 1);
  assert.equal(w.mails.length, 0);
  assert.equal(w.zeilen[0].mail_status, "keine_mail");
  assert.equal(w.zeilen[0].fehler, "kein Zugriff auf Abnahme");
  assert.ok(r.ok && r.data.meldung.includes("hat keinen Zugriff auf Abnahme – Link funktioniert für ihn nicht"));
});

test("Nicht konfiguriert (MAIL_FROM_UPDATES oder Resend fehlt): gespeichert, Meldung, Zeile „fehler“, kein Rückfall", async () => {
  for (const w of [welt({ absender: null }), welt({ resend: false })]) {
    const r = await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
    assert.equal(w.gespeichert.length, 1);
    assert.equal(w.mails.length, 0);
    assert.equal(w.zeilen[0].mail_status, "fehler");
    assert.equal(w.zeilen[0].fehler, "nicht konfiguriert");
    assert.equal(r.ok && r.data.meldung, "Gespeichert, Mail nicht verschickt: nicht konfiguriert.");
    assert.equal(w.logs.length, 1);
  }
});

test("Mail scheitert: Zuweisung bleibt, Fehler angezeigt und protokolliert", async () => {
  const w = welt({ mail: { ok: false, error: "Resend antwortete mit 500." } });
  const r = await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
  assert.equal(w.protokoll.mitarbeiterId, "anna");
  assert.equal(w.zeilen[0].mail_status, "fehler");
  assert.equal(w.zeilen[0].fehler, "Resend antwortete mit 500.");
  assert.ok(r.ok && r.data.art === "fehler" && r.data.meldung.includes("Resend antwortete mit 500."));
  assert.ok(w.logs.some((l) => l.includes("fehlgeschlagen")));
});

test("Vor der Migration (Tabelle fehlt): gespeichert, keine Mail, Meldung", async () => {
  const w = welt({ tabelle: false });
  const r = await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
  assert.equal(w.gespeichert.length, 1);
  assert.equal(w.mails.length, 0);
  assert.equal(r.ok && r.data.meldung, MELDUNG.ohneTabelle);
});

test("Abgeschlossenes Protokoll: Fehler, nichts gespeichert, keine Mail", async () => {
  const w = welt({ status: "abgeschlossen" });
  const r = await weiseZu({ protokollId: "p1", employeeId: "anna" }, w.d);
  assert.equal(r.ok, false);
  assert.equal(w.gespeichert.length, 0);
  assert.equal(w.mails.length, 0);
  assert.equal(w.zeilen.length, 0);
  assert.equal((await sendeErneut("p1", w.d)).ok, false);
});

test("Unbekannter Mitarbeiter / Protokoll: Fehler", async () => {
  const w = welt();
  assert.equal((await weiseZu({ protokollId: "p1", employeeId: "weg" }, w.d)).ok, false);
  assert.equal((await weiseZu({ protokollId: "px", employeeId: "anna" }, w.d)).ok, false);
});

test("Erneut senden: aktueller Mitarbeiter und letzte Notiz, Zuweisung unverändert, Zeile „erneut“", async () => {
  const w = welt();
  await weiseZu({ protokollId: "p1", employeeId: "ohneMail", notiz: "alt" }, w.d);
  await weiseZu({ protokollId: "p1", employeeId: "anna", notiz: "Bitte Fronten prüfen" }, w.d);
  const vorher = w.gespeichert.length;
  const r = await sendeErneut("p1", w.d);
  assert.ok(r.ok);
  assert.equal(w.gespeichert.length, vorher);
  assert.equal(w.mails.length, 2);
  assert.equal(w.mails[1].to, "anna@grabner.design");
  assert.ok(w.mails[1].text.includes("Notiz: Bitte Fronten prüfen"));
  const letzte = w.zeilen.at(-1)!;
  assert.equal(letzte.erneut, true);
  assert.equal(letzte.notiz, "Bitte Fronten prüfen");
});

test("Erneut senden: nicht bei Selbstzuweisung oder ohne Zuweisung", async () => {
  assert.equal((await sendeErneut("p1", welt({ mitarbeiterId: "ich" }).d)).ok, false);
  assert.equal((await sendeErneut("p1", welt({ mitarbeiterId: null }).d)).ok, false);
});

test("Anzeige: zugewiesen von/am aus der letzten Zuweisung, Status aus der letzten Zeile", () => {
  const namen = new Map([["ich", "Eddy Laabs"], ["chef", "Chef"]]);
  const a = zuweisungAnzeige([
    { von_employee_id: "chef", mail_status: "gesendet", fehler: null, umgeleitet_an: null, erneut: false, created_at: "2026-12-05T10:00:00Z" },
    { von_employee_id: "ich", mail_status: "keine_mail", fehler: "keine E-Mail hinterlegt", umgeleitet_an: null, erneut: false, created_at: "2026-12-06T10:00:00Z" },
    { von_employee_id: "ich", mail_status: "fehler", fehler: "nicht konfiguriert", umgeleitet_an: null, erneut: true, created_at: "2026-12-07T10:00:00Z" },
  ], namen)!;
  assert.equal(a.vonName, "Eddy Laabs");
  assert.equal(a.am, "2026-12-06T10:00:00Z");
  assert.equal(a.mailStatus, "fehler");
  assert.equal(mailStatusText(a), "Benachrichtigung: Fehler – nicht konfiguriert");
  assert.equal(zuweisungAnzeige([], namen), null);
  assert.equal(mailStatusText({ mailStatus: "gesendet", fehler: null, umgeleitetAn: null }), "Benachrichtigung gesendet");
  assert.equal(mailStatusText({ mailStatus: "keine_mail", fehler: "keine E-Mail hinterlegt", umgeleitetAn: null }), "Keine Mail – keine E-Mail hinterlegt");
});

test("Datum in Europe/Berlin (23:30 UTC = nächster Tag)", () => {
  assert.equal(datumBerlin("2026-12-07T23:30:00Z"), "08.12.2026");
});

test("Sync: Gerät ohne Mitarbeiter setzt die Zuweisung vom Server nicht zurück", () => {
  assert.deepEqual(mitarbeiterFuerSync({ mitarbeiterId: "geraet", mitarbeiterName: "G" }, { mitarbeiter_id: "anna", mitarbeiter_name: "Anna" }, "ich"), { mitarbeiterId: "geraet", mitarbeiterName: "G" });
  assert.deepEqual(mitarbeiterFuerSync({ mitarbeiterId: null, mitarbeiterName: "" }, { mitarbeiter_id: "anna", mitarbeiter_name: "Anna" }, "ich"), { mitarbeiterId: "anna", mitarbeiterName: "Anna" });
  assert.deepEqual(mitarbeiterFuerSync({ mitarbeiterId: null, mitarbeiterName: "" }, { mitarbeiter_id: null }, "ich"), { mitarbeiterId: "ich", mitarbeiterName: "" });
});

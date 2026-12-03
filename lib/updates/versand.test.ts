import test from "node:test";
import assert from "node:assert/strict";
import { blockKey, darfUpdatesSenden, empfaengerKey, mailingStatus, NUR_ADMIN, nurFehlgeschlagene, versendeUpdate, type Sender } from "./versand.ts";
import { baueBatchBody, teileInBloecke, wendeUmleitungAn } from "../mail/send.ts";
import type { Empfaenger } from "./empfaenger.ts";

const leute = (n: number): Empfaenger[] => Array.from({ length: n }, (_, i) => ({ employeeId: `e${i}`, name: `Person ${i}`, vorname: `P${i}`, email: `p${i}@grabner.design` }));
const baue = (e: Empfaenger) => ({ to: e.email, subject: "S", text: `Hallo ${e.vorname}`, replyTo: "chef@grabner.design" });

test("Rechte: Mitarbeiter darf nicht senden, es geht nichts raus", async () => {
  assert.equal(darfUpdatesSenden("mitarbeiter"), false);
  assert.equal(darfUpdatesSenden(null), false);
  assert.equal(darfUpdatesSenden("ceo"), true);
  assert.equal(darfUpdatesSenden("admin"), true);
  let aufrufe = 0;
  const sende: Sender = async (m) => { aufrufe++; return m.map(() => ({ ok: true as const, id: "x" })); };
  await assert.rejects(versendeUpdate({ rolle: "mitarbeiter", mailingId: "m", versuch: 1, empfaenger: leute(3), baueMail: baue, sende }), { message: NUR_ADMIN });
  assert.equal(aufrufe, 0);
});

test("Batch: 250 Empfänger → Blöcke 100/100/50, je Empfänger eine Mail, Fehler je Empfänger", async () => {
  assert.deepEqual(teileInBloecke(leute(250)).map((b) => b.length), [100, 100, 50]);
  const keys: string[] = [];
  const groessen: number[] = [];
  const sende: Sender = async (mails, key) => {
    keys.push(key);
    groessen.push(mails.length);
    for (const m of mails) assert.equal(typeof m.to, "string");
    return mails.map((m) => (m.to === "p7@grabner.design" ? { ok: false as const, error: "abgelehnt" } : { ok: true as const, id: `id-${m.to}` }));
  };
  const zeilen = await versendeUpdate({ rolle: "admin", mailingId: "m1", versuch: 1, empfaenger: leute(250), baueMail: baue, sende, jetzt: () => "T" });
  assert.deepEqual(groessen, [100, 100, 50]);
  assert.equal(new Set(keys).size, 3);
  assert.equal(zeilen.length, 250);
  const p7 = zeilen.find((z) => z.employeeId === "e7");
  assert.deepEqual(p7, { employeeId: "e7", email: "p7@grabner.design", status: "fehler", resendId: null, fehler: "abgelehnt", gesendetAm: null });
  assert.equal(zeilen.filter((z) => z.status === "ok").length, 249);
  assert.equal(mailingStatus(249, 1), "teilweise");
  assert.equal(mailingStatus(3, 0), "fertig");
});

test("Block scheitert als Ganzes (Netz): jeder Empfänger mit Fehler, nichts verschluckt", async () => {
  const sende: Sender = async () => { throw new Error("Netz weg"); };
  const zeilen = await versendeUpdate({ rolle: "ceo", mailingId: "m", versuch: 1, empfaenger: leute(2), baueMail: baue, sende });
  assert.deepEqual(zeilen.map((z) => [z.status, z.fehler]), [["fehler", "Netz weg"], ["fehler", "Netz weg"]]);
});

test("Idempotency-Key: aus Versand-ID + Mitarbeiter-IDs, unabhängig von der Reihenfolge, ≤ 256 Zeichen", () => {
  assert.equal(empfaengerKey("m1", "e1"), "update/m1/e1");
  const a = blockKey("m1", 1, ["e1", "e2", "e3"]);
  assert.equal(a, blockKey("m1", 1, ["e3", "e1", "e2"]));
  assert.notEqual(a, blockKey("m2", 1, ["e1", "e2", "e3"]));
  assert.notEqual(a, blockKey("m1", 2, ["e1", "e2", "e3"]));
  assert.notEqual(a, blockKey("m1", 1, ["e1", "e2"]));
  assert.ok(blockKey("8f9c1c1e-0000-4000-8000-000000000000", 12, leute(100).map((e) => e.employeeId)).length <= 256);
});

test("Erneut senden: nur Fehlgeschlagene, nie bereits Belieferte", async () => {
  const bisher = [
    { employeeId: "e0", status: "ok" as const },
    { employeeId: "e1", status: "fehler" as const },
    { employeeId: "e2", status: "fehler" as const },
  ];
  assert.deepEqual(nurFehlgeschlagene(bisher), ["e1", "e2"]);
  const an: string[] = [];
  const sende: Sender = async (mails) => { an.push(...mails.map((m) => m.to)); return mails.map(() => ({ ok: true as const, id: "x" })); };
  // Auch wenn e0 versehentlich in der Liste stünde: bereitsOk schützt.
  await versendeUpdate({ rolle: "admin", mailingId: "m", versuch: 2, empfaenger: leute(3), bereitsOk: new Set(["e0"]), baueMail: baue, sende });
  assert.deepEqual(an, ["p1@grabner.design", "p2@grabner.design"]);
});

test("Testschutz MAIL_REDIRECT_TO greift auch im Batch, je Mail eigener Empfänger", () => {
  const body = baueBatchBody([baue(leute(1)[0]), baue(leute(2)[1])], "Schlutte <schlutte@grabner.design>", "test@grabner.design");
  assert.deepEqual(body.map((b) => b.to), [["test@grabner.design"], ["test@grabner.design"]]);
  assert.deepEqual(body.map((b) => b.subject), ["[TEST → p0@grabner.design] S", "[TEST → p1@grabner.design] S"]);
  assert.ok(body.every((b) => !("bcc" in b)));
  assert.equal(body[0].reply_to, "chef@grabner.design");
  const ohne = baueBatchBody([baue(leute(1)[0])], "Schlutte <schlutte@grabner.design>", null);
  assert.deepEqual(ohne[0].to, ["p0@grabner.design"]);
  assert.equal(wendeUmleitungAn({ to: "a@b.de", subject: "X" }, null).subject, "X");
});

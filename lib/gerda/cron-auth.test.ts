import test from "node:test";
import assert from "node:assert/strict";
import { cronErlaubt, geheimnisAusHeadern } from "./cron-auth.ts";

const H = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });
const geheim = "s3cr3t-0123456789abcdef";

test("ohne / mit falschem Geheimnis → nein; richtig → ja (Bearer oder x-cron-secret)", () => {
  assert.equal(cronErlaubt(geheimnisAusHeadern(H({})), geheim), false);
  assert.equal(cronErlaubt(geheimnisAusHeadern(H({ authorization: "Bearer falsch" })), geheim), false);
  assert.equal(cronErlaubt(geheimnisAusHeadern(H({ authorization: `Bearer ${geheim}` })), geheim), true);
  assert.equal(cronErlaubt(geheimnisAusHeadern(H({ "x-cron-secret": geheim })), geheim), true);
});

test("nicht gesetztes oder zu kurzes CRON_SECRET akzeptiert nie etwas", () => {
  assert.equal(cronErlaubt("", ""), false);
  assert.equal(cronErlaubt("kurz", "kurz"), false);
  assert.equal(cronErlaubt("x", undefined), false);
});

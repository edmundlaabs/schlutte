import { test } from "node:test";
import assert from "node:assert/strict";
import { baueAnfrage, istEndzustand, leseAuftrag, leseKosten, leseStatus, pruefeWebhook, signiereWebhook, statusUrl } from "./higgsfield.ts";
import { baueAuftrag, freiePlaetze, loesePresetsAuf, projektModelle, schaetzeKosten } from "./auftrag.ts";
import { STANDARD_EINSTELLUNGEN, STANDARD_MODELLE } from "./einstellungen.ts";
import type { VisuPreset } from "./presets.ts";

const seedream = STANDARD_MODELLE.find((m) => m.key === "seedream")!;

test("Higgsfield: Anfrage mit Modell-Parametern, Prompt, Bild, Auflösung und Webhook", () => {
  const a = baueAnfrage(seedream, "Make it real.", "https://x.supabase.co/sign/a.png?token=1", "https://schlutte.app/api/visu/webhook");
  assert.equal(a.url, "https://api.higgsfield.ai/bytedance/seedream/v5.0/pro/edit?hf_webhook=https%3A%2F%2Fschlutte.app%2Fapi%2Fvisu%2Fwebhook");
  assert.deepEqual(a.body, { aspect_ratio: "auto", prompt: "Make it real.", image_urls: ["https://x.supabase.co/sign/a.png?token=1"], resolution: "2k" });
  // Parameter dürfen Prompt und Bild nicht überschreiben
  const b = baueAnfrage({ modell_id: "kling-image/v4.0/edit", aufloesung: "4k", parameter: { prompt: "böse", image_urls: ["x"] } }, "P", "https://b");
  assert.equal(b.body.prompt, "P");
  assert.deepEqual(b.body.image_urls, ["https://b"]);
  assert.equal(b.url, "https://api.higgsfield.ai/kling-image/v4.0/edit");
  assert.throws(() => baueAnfrage({ modell_id: "../admin", aufloesung: "", parameter: {} }, "P", "https://b"));
  assert.throws(() => statusUrl("../x"));
});

test("Higgsfield: Antworten, Kosten und Status lesen", () => {
  assert.equal(leseAuftrag({ status: "queued", request_id: "abc-123" }).requestId, "abc-123");
  assert.throws(() => leseAuftrag({}));
  assert.equal(leseKosten({ usd: "0.108" }), 0.108);
  assert.equal(leseKosten({ usd: "x" }), null);
  const fertig = leseStatus({ status: "completed", request_id: "r1", images: [{ url: "https://cdn.hf/x.png" }] });
  assert.deepEqual(fertig, { status: "completed", requestId: "r1", bildUrl: "https://cdn.hf/x.png", fehler: null });
  // Webhook-Umschlag mit payload
  assert.equal(leseStatus({ status: "completed", request_id: "r2", payload: { images: [{ url: "https://cdn.hf/y.png" }] } }).bildUrl, "https://cdn.hf/y.png");
  assert.equal(leseStatus({ status: "in_progress" }).bildUrl, null);
  assert.match(leseStatus({ status: "nsfw" }).fehler!, /Inhaltsfilter/);
  assert.equal(leseStatus({ status: "failed", error: "bad input" }).fehler, "bad input");
  assert.equal(leseStatus({ status: "komisch" }).status, "unbekannt");
  assert.equal(leseStatus({ status: "completed", images: [{ url: "http://unsicher" }] }).bildUrl, null);
  assert.equal(istEndzustand("completed"), true);
  assert.equal(istEndzustand("queued"), false);
});

test("Higgsfield: Webhook-Signatur (Standard Webhooks)", () => {
  const secret = "whsec_" + Buffer.from("geheimer-schluessel-123").toString("base64");
  const body = JSON.stringify({ request_id: "r1", status: "completed" });
  const sig = signiereWebhook(secret, "msg_1", "1700000000", body);
  assert.equal(pruefeWebhook(secret, { id: "msg_1", timestamp: "1700000000", signatur: sig }, body, 1700000100), true);
  assert.equal(pruefeWebhook(secret, { id: "msg_1", timestamp: "1700000000", signatur: `v1,AAAA ${sig}` }, body, 1700000100), true);
  assert.equal(pruefeWebhook(secret, { id: "msg_1", timestamp: "1700000000", signatur: sig }, body + " ", 1700000100), false);
  assert.equal(pruefeWebhook(secret, { id: "msg_2", timestamp: "1700000000", signatur: sig }, body, 1700000100), false);
  assert.equal(pruefeWebhook(secret, { id: "msg_1", timestamp: "1700000000", signatur: sig }, body, 1700000400), false); // zu alt
  assert.equal(pruefeWebhook("", { id: "msg_1", timestamp: "1700000000", signatur: sig }, body, 1700000100), false);
  assert.equal(pruefeWebhook(secret, { id: "msg_1", timestamp: "1700000000", signatur: null }, body, 1700000100), false);
});

const p = (id: string, kategorie: string, extra: Partial<VisuPreset> = {}): VisuPreset => ({
  id, kategorie: kategorie as VisuPreset["kategorie"], name: id, beschreibung: "", prompt_en: `${id} text`, version: 1,
  vorgaenger_id: null, aktiv: true, sortierung: 0, created_by: null, created_at: "2026-12-14", ...extra,
});

test("Auftrag: Presets auflösen (Ansicht vor Projekt, neueste aktive Fassung, Rückfall)", () => {
  const alle = [
    { ...p("basis", "basis"), prompt_en: "{ansicht_hinweis}\nFloor: {boden_prompt} Walls: {wand_prompt} Light: {licht_prompt}" },
    p("eiche", "boden"), p("eiche2", "boden", { vorgaenger_id: "eiche", version: 2 }), p("nuss", "boden"),
    p("matt", "wand"), p("licht", "licht"), p("licht-aus", "licht", { aktiv: false }),
    { ...p("scharf", "verschaerfung"), prompt_en: "Do not add: {qc_befunde}." },
  ];
  const r = loesePresetsAuf(alle, { boden_id: "eiche", licht_id: "licht-aus" }, { boden_id: "nuss" });
  assert.equal(r.boden.id, "nuss");
  const r2 = loesePresetsAuf(alle, { boden_id: "eiche" }, null);
  assert.equal(r2.boden.id, "eiche2"); // alte gespeicherte Fassung → neueste
  assert.equal(r2.licht.id, "licht"); // inaktiv → erstes aktives
  const { prompt, snapshot } = baueAuftrag(r2, "Keep the sofa.", null);
  assert.equal(prompt, "Keep the sofa.\nFloor: eiche2 text. Walls: matt text. Light: licht text.");
  assert.equal(snapshot.boden.id, "eiche2");
  assert.equal(snapshot.verschaerfung, undefined);
  const retry = baueAuftrag(r2, "", { befunde: ["new lamp"] });
  assert.match(retry.prompt, /Do not add: new lamp\.$/);
  assert.equal(retry.snapshot.verschaerfung?.id, "scharf");
  assert.throws(() => loesePresetsAuf(alle.filter((x) => x.kategorie !== "basis"), {}, {}), /Basis/);
});

test("Auftrag: Modelle, Kosten, freie Plätze", () => {
  const e = STANDARD_EINSTELLUNGEN;
  assert.deepEqual(projektModelle(e, ["kling", "grok"]).map((m) => m.key), ["kling"]); // grok inaktiv
  assert.deepEqual(projektModelle(e, []).map((m) => m.key), ["seedream", "kling"]);
  assert.equal(schaetzeKosten(projektModelle(e, []), 6), Math.round((0.108 + 0.094) * 6 * 10000) / 10000);
  assert.equal(freiePlaetze(6, 4, 10), 2);
  assert.equal(freiePlaetze(6, 7, 10), 0);
  assert.equal(freiePlaetze(0, 0, 3), 1);
});

import { createHmac, timingSafeEqual } from "node:crypto";
import type { VisuModell } from "./einstellungen.ts";

/**
 * Higgsfield-API (rein, getestet): Anfrage bauen, Antworten und Status lesen, Webhook-Signatur prüfen.
 * Asynchron: POST /{modell-id} → request_id; Status GET /requests/{id}/status; Ergebnis images[].url (verfällt nach ~7 Tagen).
 * Webhook per Query ?hf_webhook=…, signiert nach „Standard Webhooks“ (HMAC-SHA256, Secret whsec_…).
 */

export const HF_BASIS = "https://api.higgsfield.ai";

export function authHeader(keyId: string, keySecret: string): string {
  return `Key ${keyId}:${keySecret}`;
}

export type HfAnfrage = { url: string; body: Record<string, unknown> };

/** Anfrage für ein Bild-Edit-Modell: Modell-Parameter + Prompt + Eingabebild + Auflösung (unsere Felder gewinnen). */
export function baueAnfrage(modell: Pick<VisuModell, "modell_id" | "aufloesung" | "parameter">, prompt: string, bildUrl: string, webhookUrl?: string | null): HfAnfrage {
  const id = modell.modell_id.replace(/^\/+|\/+$/g, "");
  if (!/^[a-z0-9][a-z0-9._\-/]*$/i.test(id) || id.includes("..")) throw new Error(`Ungültige Modell-ID: ${modell.modell_id}`);
  const body: Record<string, unknown> = { ...modell.parameter, prompt, image_urls: [bildUrl] };
  if (modell.aufloesung) body.resolution = modell.aufloesung;
  const url = `${HF_BASIS}/${id}${webhookUrl ? `?hf_webhook=${encodeURIComponent(webhookUrl)}` : ""}`;
  return { url, body };
}

export function schaetzUrl(modellId: string): string {
  return `${HF_BASIS}/estimate/${modellId.replace(/^\/+|\/+$/g, "")}`;
}

export function statusUrl(requestId: string): string {
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(requestId)) throw new Error("Ungültige request_id.");
  return `${HF_BASIS}/requests/${requestId}/status`;
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Antwort auf das Abschicken: request_id ist Pflicht. */
export function leseAuftrag(json: unknown): { requestId: string } {
  const o = obj(json);
  const id = o?.request_id ?? o?.id;
  if (typeof id !== "string" || !id) throw new Error("Higgsfield hat keine request_id geliefert.");
  return { requestId: id };
}

/** Kostenschätzung {"usd":"0.108"} → Zahl oder null. */
export function leseKosten(json: unknown): number | null {
  const o = obj(json);
  const n = Number(o?.usd ?? o?.cost_usd ?? NaN);
  return Number.isFinite(n) && n >= 0 && n < 1000 ? Math.round(n * 10000) / 10000 : null;
}

export type HfStatus = "queued" | "in_progress" | "completed" | "failed" | "nsfw" | "canceled" | "unbekannt";
export type HfErgebnis = { status: HfStatus; requestId: string | null; bildUrl: string | null; fehler: string | null };

const STATUS = new Set<HfStatus>(["queued", "in_progress", "completed", "failed", "nsfw", "canceled"]);

function ersteUrl(v: unknown): string | null {
  if (typeof v === "string") return /^https:\/\//.test(v) ? v : null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const u = ersteUrl(x);
      if (u) return u;
    }
    return null;
  }
  const o = obj(v);
  if (!o) return null;
  return ersteUrl(o.url) ?? ersteUrl(o.images) ?? ersteUrl(o.image);
}

/** Status-Antwort oder Webhook-Umschlag ({request_id, status, error, payload}) lesen. */
export function leseStatus(json: unknown): HfErgebnis {
  const o = obj(json) ?? {};
  const roh = String(o.status ?? "").toLowerCase();
  const status: HfStatus = STATUS.has(roh as HfStatus) ? (roh as HfStatus) : "unbekannt";
  const payload = obj(o.payload) ?? obj(o.output) ?? obj(o.result);
  const bildUrl = ersteUrl(o.images) ?? ersteUrl(payload?.images) ?? ersteUrl(payload?.image) ?? ersteUrl(o.image) ?? ersteUrl(o.output);
  const err = o.error ?? payload?.error;
  const fehler =
    status === "nsfw" ? "Vom Inhaltsfilter des Anbieters abgelehnt (nsfw)."
    : status === "canceled" ? "Beim Anbieter abgebrochen."
    : err ? (typeof err === "string" ? err : String(obj(err)?.message ?? JSON.stringify(err))).slice(0, 500)
    : status === "failed" ? "Berechnung fehlgeschlagen (ohne Angabe)."
    : null;
  const requestId = typeof o.request_id === "string" ? o.request_id : null;
  return { status, requestId, bildUrl: status === "completed" ? bildUrl : null, fehler };
}

/** Endzustände, nach denen nicht mehr gefragt wird. */
export function istEndzustand(s: HfStatus): boolean {
  return s === "completed" || s === "failed" || s === "nsfw" || s === "canceled";
}

/**
 * Standard-Webhooks-Signatur prüfen: HMAC-SHA256 über "{id}.{timestamp}.{body}" mit dem base64-Schlüssel hinter „whsec_“.
 * Header `webhook-signature` kann mehrere „v1,<base64>“ (durch Leerzeichen getrennt) enthalten. Zeitfenster ±5 min.
 */
export function pruefeWebhook(
  secret: string,
  kopf: { id: string | null; timestamp: string | null; signatur: string | null },
  body: string,
  jetztSek = Math.floor(Date.now() / 1000),
  toleranzSek = 300,
): boolean {
  if (!secret || !kopf.id || !kopf.timestamp || !kopf.signatur) return false;
  const ts = Number(kopf.timestamp);
  if (!Number.isInteger(ts) || Math.abs(jetztSek - ts) > toleranzSek) return false;
  const schluessel = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  if (!schluessel.length) return false;
  const soll = createHmac("sha256", schluessel).update(`${kopf.id}.${kopf.timestamp}.${body}`).digest();
  return kopf.signatur.split(" ").some((teil) => {
    const [version, wert] = teil.split(",", 2);
    if (version !== "v1" || !wert) return false;
    const ist = Buffer.from(wert, "base64");
    return ist.length === soll.length && timingSafeEqual(ist, soll);
  });
}

/** Signatur erzeugen (für Tests). */
export function signiereWebhook(secret: string, id: string, timestamp: string, body: string): string {
  const schluessel = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  return `v1,${createHmac("sha256", schluessel).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

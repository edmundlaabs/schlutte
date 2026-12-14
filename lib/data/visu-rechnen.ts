import "server-only";

import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalisiereEinstellungen, type VisuEinstellungen, type VisuModell } from "@/lib/visu/einstellungen";
import type { VisuPreset } from "@/lib/visu/presets";
import { baueAuftrag, freiePlaetze, loesePresetsAuf, projektModelle } from "@/lib/visu/auftrag";
import { authHeader, baueAnfrage, istEndzustand, leseAuftrag, leseKosten, leseStatus, schaetzUrl, statusUrl, type HfErgebnis } from "@/lib/visu/higgsfield";
import { BUCKET, pfade } from "@/lib/visu/pfade";
import type { AnsichtZeile, ProjektZeile } from "@/lib/data/visu";

/**
 * Berechnung über Higgsfield. Alles mit Service-Role (auch aus Webhook und Abgleich ohne Sitzung);
 * den Zugang prüft die aufrufende Server Action bzw. die Webhook-Signatur.
 *
 * Ablauf: Versionen „wartend“ anlegen → verteile() startet bis max_parallel („laeuft“, request_id) →
 * Webhook oder Abgleich holt das Ergebnis sofort in den Speicher (PNG + Vorschau-JPG) → „fertig“.
 */

export type VersionStatus = "wartend" | "laeuft" | "fertig" | "fehler" | "verworfen";

export type VersionZeile = {
  id: string;
  ansicht_id: string;
  nr: number;
  status: VersionStatus;
  modell: string;
  parameter: Record<string, unknown>;
  prompt: string;
  eingabe_path: string | null;
  ergebnis_path: string | null;
  vorschau_path: string | null;
  provider_request_id: string | null;
  kosten_usd: number | null;
  qc_status: string | null;
  fehler: string | null;
  auto_retry_von: string | null;
  created_at: string;
  gestartet_at: string | null;
  fertig_at: string | null;
};

export const VERSION_SPALTEN =
  "id, ansicht_id, nr, status, modell, parameter, prompt, eingabe_path, ergebnis_path, vorschau_path, provider_request_id, kosten_usd, qc_status, fehler, auto_retry_von, created_at, gestartet_at, fertig_at";

/** Eingabebilder über dieser Größe gehen als JPEG (q95) raus – Anbieter-Grenze liegt bei ~30 MB. */
const MAX_EINGABE_BYTES = 25 * 1024 * 1024;
const MAX_ERGEBNIS_BYTES = 80 * 1024 * 1024;
/** Signed URL für das Eingabebild: lang genug für die Warteschlange beim Anbieter. */
const EINGABE_URL_SEKUNDEN = 6 * 60 * 60;
const VORSCHAU_PX = 1600;

// ── Zugang ───────────────────────────────────────────────────────────────────

/** Wert bereinigen: Leerraum, umschließende Anführungszeichen, vorangestelltes „Key “. */
const sauber = (v: string | undefined) => (v ?? "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2").trim().replace(/^Key\s+/i, "");
const env = (...namen: string[]) => namen.map((n) => sauber(process.env[n])).find(Boolean) ?? "";

function teile(kombi: string): { id: string; secret: string } | null {
  const i = kombi.indexOf(":");
  return i > 0 && i < kombi.length - 1 ? { id: kombi.slice(0, i).trim(), secret: kombi.slice(i + 1).trim() } : null;
}

/** Zugang aus HF_API_KEY_ID/HF_API_KEY_SECRET (oder Varianten, auch kombiniert „id:secret“ wie HF_KEY/HF_CREDENTIALS der SDKs). */
export function hfZugang(): { id: string; secret: string } | null {
  const id = env("HF_API_KEY_ID", "HIGGSFIELD_API_KEY_ID", "HF_KEY_ID", "HIGGSFIELD_KEY_ID");
  const secret = env("HF_API_KEY_SECRET", "HIGGSFIELD_API_KEY_SECRET", "HF_KEY_SECRET", "HIGGSFIELD_KEY_SECRET", "HF_API_SECRET", "HIGGSFIELD_API_SECRET");
  // Steht im ID-Feld schon „id:secret“, gilt das (häufiger Eintragungsfehler).
  if (id.includes(":")) return teile(id);
  if (id && secret) return { id, secret };
  return teile(env("HF_CREDENTIALS", "HF_KEY", "HF_API_KEY", "HIGGSFIELD_API_KEY", "HIGGSFIELD_KEY"));
}

/** Form der Zugangsdaten (nie die Werte) für die Fehlersuche durch CEO/Admin. */
export function hfZugangForm(): string {
  const roh = (n: string) => process.env[n] ?? "";
  const form = (n: string) => {
    const v = roh(n);
    if (!v) return `${n}: fehlt`;
    const t = v.trim();
    const merk = [
      `${t.length} Zeichen`,
      v !== t ? "Leerraum am Rand" : "",
      /^["']/.test(t) ? "Anführungszeichen" : "",
      t.includes(":") ? "enthält Doppelpunkt" : "",
      /\s/.test(t) ? "Leerzeichen innen" : "",
      /^Key\s/i.test(t) ? "beginnt mit „Key“" : "",
    ].filter(Boolean);
    return `${n}: ${merk.join(", ")}`;
  };
  return ["HF_API_KEY_ID", "HF_API_KEY_SECRET"].map(form).join(" · ");
}

/** Nur die NAMEN vorhandener Higgsfield-Variablen (Fehlersuche für CEO/Admin, nie die Werte). */
export function hfVariablenNamen(): string[] {
  return Object.keys(process.env).filter((n) => /^(HF|HIGGS)/i.test(n) && process.env[n]?.trim()).sort();
}

/** Webhook nur, wo Higgsfield die Adresse ohne Vercel-Anmeldung erreicht (Produktion) und ein Secret gesetzt ist. */
export function webhookUrl(): string | null {
  if (!env("HF_WEBHOOK_SECRET", "HIGGSFIELD_WEBHOOK_SECRET")) return null;
  const fest = process.env.VISU_WEBHOOK_URL?.trim();
  if (fest) return fest;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (process.env.VERCEL_ENV !== "production" || !host) return null;
  return `https://${host}/api/visu/webhook`;
}

async function mitTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(ms), cache: "no-store" });
}

// ── Laden (Service-Role) ─────────────────────────────────────────────────────

export async function ladeEinstellungenIntern(): Promise<VisuEinstellungen> {
  const { data, error } = await createAdminClient().from("visu_einstellungen").select("daten").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Einstellungen konnten nicht geladen werden: ${error.message}`);
  return normalisiereEinstellungen(data?.daten ?? {});
}

async function ladePresetsIntern(): Promise<VisuPreset[]> {
  const { data, error } = await createAdminClient()
    .from("visu_presets")
    .select("id, kategorie, name, beschreibung, prompt_en, version, vorgaenger_id, aktiv, sortierung, created_by, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Presets konnten nicht geladen werden: ${error.message}`);
  return (data ?? []) as VisuPreset[];
}

// ── Anlegen ──────────────────────────────────────────────────────────────────

async function neueVersion(zeile: Omit<VersionZeile, "id" | "nr" | "created_at" | "ergebnis_path" | "vorschau_path" | "provider_request_id" | "kosten_usd" | "qc_status" | "fehler" | "gestartet_at" | "fertig_at"> & { preset_snapshot: unknown; created_by: string | null }): Promise<VersionZeile> {
  const admin = createAdminClient();
  // Nummer per Funktion, Einfügen danach: bei gleichzeitigen Aufträgen fängt der Unique-Index (ansicht_id, nr) ab → neu versuchen.
  for (let versuch = 0; versuch < 5; versuch++) {
    const { data: nr, error: e1 } = await admin.rpc("visu_naechste_nr", { p_ansicht: zeile.ansicht_id });
    if (e1) throw new Error(`Versionsnummer nicht vergeben: ${e1.message}`);
    const { data, error } = await admin.from("visu_versionen").insert({ ...zeile, nr }).select(VERSION_SPALTEN).single();
    if (!error) return data as VersionZeile;
    if (error.code !== "23505") throw new Error(`Version konnte nicht angelegt werden: ${error.message}`);
  }
  throw new Error("Version konnte nicht angelegt werden (Nummernkonflikt).");
}

export type RechenAuftrag = { projekt: ProjektZeile; ansichten: AnsichtZeile[]; modellKeys: string[] | null; nutzerId: string | null };

/** Je Ansicht × Modell eine Version „wartend“ anlegen, dann verteilen. */
export async function starteBerechnung(a: RechenAuftrag): Promise<{ angelegt: number; modelle: VisuModell[] }> {
  if (!hfZugang()) throw new Error("Der Higgsfield-Zugang fehlt (HF_API_KEY_ID und HF_API_KEY_SECRET in Vercel eintragen).");
  const [einstellungen, presets] = await Promise.all([ladeEinstellungenIntern(), ladePresetsIntern()]);
  const modelle = projektModelle(einstellungen, a.modellKeys ?? a.projekt.modelle);
  if (!modelle.length) throw new Error("Kein aktives Modell gewählt.");
  if (!a.ansichten.length) throw new Error("Keine Ansicht gewählt.");

  let angelegt = 0;
  for (const ansicht of a.ansichten) {
    const aufgeloest = loesePresetsAuf(presets, a.projekt.presets, ansicht.presets_override);
    const { prompt, snapshot } = baueAuftrag(aufgeloest, ansicht.hinweis_en, null);
    for (const m of modelle) {
      await neueVersion({
        ansicht_id: ansicht.id, status: "wartend", modell: m.key,
        parameter: { modell_id: m.modell_id, label: m.label, aufloesung: m.aufloesung, preis_usd: m.preis_usd, ...m.parameter },
        prompt, preset_snapshot: snapshot, eingabe_path: ansicht.bereinigt_path ?? ansicht.original_path,
        auto_retry_von: null, created_by: a.nutzerId,
      });
      angelegt++;
    }
  }
  const admin = createAdminClient();
  if (a.projekt.status === "entwurf") await admin.from("visu_projekte").update({ status: "in_arbeit", updated_at: new Date().toISOString() }).eq("id", a.projekt.id);
  await verteile();
  return { angelegt, modelle };
}

// ── Verteilen und Abschicken ─────────────────────────────────────────────────

/** Wartende Versionen starten, solange Plätze frei sind (max_parallel über alle Projekte). */
export async function verteile(): Promise<number> {
  const admin = createAdminClient();
  const einstellungen = await ladeEinstellungenIntern();
  const [{ count: laufend }, { count: wartend }] = await Promise.all([
    admin.from("visu_versionen").select("id", { count: "exact", head: true }).eq("status", "laeuft"),
    admin.from("visu_versionen").select("id", { count: "exact", head: true }).eq("status", "wartend"),
  ]);
  const frei = freiePlaetze(einstellungen.max_parallel, laufend ?? 0, wartend ?? 0);
  if (!frei) return 0;
  const { data } = await admin.from("visu_versionen").select(VERSION_SPALTEN).eq("status", "wartend").order("created_at").limit(frei);
  const gestartet = await Promise.allSettled(
    ((data ?? []) as VersionZeile[]).map(async (v) => {
      // Beanspruchen: nur wer „wartend → laeuft“ schafft, schickt ab (Webhook und Abgleich können gleichzeitig verteilen).
      const { data: claim } = await admin
        .from("visu_versionen").update({ status: "laeuft", gestartet_at: new Date().toISOString() })
        .eq("id", v.id).eq("status", "wartend").select("id");
      if (!claim?.length) return false;
      await schickeAb(v);
      return true;
    }),
  );
  return gestartet.filter((r) => r.status === "fulfilled" && r.value).length;
}

/** Eingabebild: Original (oder bereinigt); über 25 MB einmalig als JPEG q95 daneben ablegen. */
async function eingabePfad(v: VersionZeile): Promise<string> {
  const pfad = v.eingabe_path;
  if (!pfad) throw new Error("Kein Eingabebild.");
  const admin = createAdminClient();
  const ordner = pfad.slice(0, pfad.lastIndexOf("/"));
  const datei = pfad.slice(pfad.lastIndexOf("/") + 1);
  const { data: liste } = await admin.storage.from(BUCKET).list(ordner, { search: datei.replace(/\.[^.]+$/, "") });
  const eintrag = liste?.find((x) => x.name === datei);
  const groesse = Number((eintrag?.metadata as { size?: number } | null)?.size ?? 0);
  if (!eintrag) throw new Error("Das Eingabebild fehlt im Speicher.");
  if (groesse <= MAX_EINGABE_BYTES) return pfad;
  const jpgPfad = `${ordner}/${datei.replace(/\.[^.]+$/, "")}_eingabe.jpg`;
  if (liste?.some((x) => x.name === jpgPfad.slice(ordner.length + 1))) return jpgPfad;
  const { data: blob, error } = await admin.storage.from(BUCKET).download(pfad);
  if (error || !blob) throw new Error(`Eingabebild nicht lesbar: ${error?.message ?? "leer"}`);
  const jpg = await sharp(Buffer.from(await blob.arrayBuffer())).flatten({ background: "#ffffff" }).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
  const { error: e2 } = await admin.storage.from(BUCKET).upload(jpgPfad, jpg, { contentType: "image/jpeg", upsert: true });
  if (e2) throw new Error(`Eingabebild nicht gespeichert: ${e2.message}`);
  return jpgPfad;
}

async function schickeAb(v: VersionZeile): Promise<void> {
  const admin = createAdminClient();
  const zugang = hfZugang();
  const setze = (patch: Record<string, unknown>) => admin.from("visu_versionen").update(patch).eq("id", v.id);
  try {
    if (!zugang) throw new Error("Der Higgsfield-Zugang fehlt.");
    const pfad = await eingabePfad(v);
    const { data: signiert, error } = await admin.storage.from(BUCKET).createSignedUrl(pfad, EINGABE_URL_SEKUNDEN);
    if (error || !signiert) throw new Error(`Eingabe-Link nicht erzeugt: ${error?.message ?? "leer"}`);
    const p = v.parameter ?? {};
    const modell = {
      modell_id: String(p.modell_id ?? ""), aufloesung: String(p.aufloesung ?? ""),
      parameter: Object.fromEntries(Object.entries(p).filter(([k]) => !["modell_id", "label", "aufloesung", "preis_usd"].includes(k))),
    };
    const anfrage = baueAnfrage(modell, v.prompt, signiert.signedUrl, webhookUrl());
    const kopf = { Authorization: authHeader(zugang.id, zugang.secret), "Content-Type": "application/json", Accept: "application/json" };

    const schaetzung = mitTimeout(schaetzUrl(modell.modell_id), { method: "POST", headers: kopf, body: JSON.stringify(anfrage.body) }, 8000)
      .then(async (r) => (r.ok ? leseKosten(await r.json()) : null))
      .catch(() => null);
    const antwort = await mitTimeout(anfrage.url, { method: "POST", headers: { ...kopf, "Idempotency-Key": v.id }, body: JSON.stringify(anfrage.body) }, 25000);
    const text = await antwort.text();
    if (!antwort.ok) {
      // Überlastung/Anbieterfehler: zurück in die Warteschlange; sonst ist die Anfrage selbst falsch.
      if (antwort.status === 429 || antwort.status >= 500) {
        await setze({ status: "wartend", gestartet_at: null });
        return;
      }
      if (/not_enough_credits/i.test(text)) throw new Error("Higgsfield: Das API-Guthaben reicht nicht. Bitte in der Higgsfield-Konsole (API) aufladen und neu rechnen.");
      if (antwort.status === 401) throw new Error(`Higgsfield 401: Zugangsdaten abgelehnt (${text.slice(0, 120)}).`);
      throw new Error(`Higgsfield ${antwort.status}: ${text.slice(0, 300)}`);
    }
    const { requestId } = leseAuftrag(JSON.parse(text));
    const kosten = (await schaetzung) ?? (Number.isFinite(Number(p.preis_usd)) ? Number(p.preis_usd) : null);
    await setze({ provider_request_id: requestId, kosten_usd: kosten, eingabe_path: pfad });
  } catch (e) {
    await setze({ status: "fehler", fehler: (e instanceof Error ? e.message : String(e)).slice(0, 500), fertig_at: new Date().toISOString() });
  }
}

// ── Ergebnis ─────────────────────────────────────────────────────────────────

/** Ergebnisbild sofort in den Speicher (PNG in voller Größe + Vorschau-JPG 1600 px), dann „fertig“. */
async function uebernehme(v: VersionZeile, bildUrl: string): Promise<void> {
  const admin = createAdminClient();
  const antwort = await mitTimeout(bildUrl, {}, 30000);
  if (!antwort.ok) throw new Error(`Ergebnis nicht abrufbar (${antwort.status}).`);
  const roh = Buffer.from(await antwort.arrayBuffer());
  if (roh.length > MAX_ERGEBNIS_BYTES) throw new Error("Ergebnis ist zu groß.");
  const bild = sharp(roh, { limitInputPixels: 300_000_000 });
  const png = await bild.clone().png({ compressionLevel: 6 }).toBuffer();
  const vorschau = await bild.clone().resize({ width: VORSCHAU_PX, height: VORSCHAU_PX, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer();
  const { data: ansicht } = await admin.from("visu_ansichten").select("id, projekt_id").eq("id", v.ansicht_id).maybeSingle();
  if (!ansicht) return; // inzwischen gelöscht
  const ergebnis = pfade.version(ansicht.projekt_id, ansicht.id, v.nr);
  const vorschauPfad = pfade.versionVorschau(ansicht.projekt_id, ansicht.id, v.nr);
  const [a, b] = await Promise.all([
    admin.storage.from(BUCKET).upload(ergebnis, png, { contentType: "image/png", upsert: true }),
    admin.storage.from(BUCKET).upload(vorschauPfad, vorschau, { contentType: "image/jpeg", upsert: true }),
  ]);
  if (a.error || b.error) throw new Error(`Ergebnis nicht gespeichert: ${(a.error ?? b.error)!.message}`);
  await admin
    .from("visu_versionen")
    .update({ status: "fertig", ergebnis_path: ergebnis, vorschau_path: vorschauPfad, fertig_at: new Date().toISOString(), fehler: null })
    .eq("id", v.id).eq("status", "laeuft");
  await admin.from("visu_projekte").update({ updated_at: new Date().toISOString() }).eq("id", ansicht.projekt_id);
}

/** Endzustand einer laufenden Version verarbeiten (aus Webhook oder Abgleich). */
async function verarbeite(v: VersionZeile, s: HfErgebnis): Promise<void> {
  if (v.status !== "laeuft" || !istEndzustand(s.status)) return;
  const admin = createAdminClient();
  try {
    if (s.status === "completed") {
      if (!s.bildUrl) throw new Error("Fertig gemeldet, aber ohne Bild.");
      await uebernehme(v, s.bildUrl);
    } else {
      await admin.from("visu_versionen").update({ status: "fehler", fehler: s.fehler, fertig_at: new Date().toISOString() }).eq("id", v.id).eq("status", "laeuft");
    }
  } catch (e) {
    await admin
      .from("visu_versionen")
      .update({ status: "fehler", fehler: (e instanceof Error ? e.message : String(e)).slice(0, 500), fertig_at: new Date().toISOString() })
      .eq("id", v.id).eq("status", "laeuft");
  }
}

/** Webhook-Inhalt (Signatur schon geprüft) verarbeiten. */
export async function verarbeiteWebhook(json: unknown): Promise<void> {
  const s = leseStatus(json);
  if (!s.requestId) return;
  const { data } = await createAdminClient().from("visu_versionen").select(VERSION_SPALTEN).eq("provider_request_id", s.requestId).maybeSingle();
  if (data) await verarbeite(data as VersionZeile, s);
  await verteile();
}

/**
 * Abgleich (Rückfall ohne Webhook, z. B. Vorschau-Umgebung): laufende Versionen eines Projekts beim Anbieter abfragen,
 * Ergebnisse übernehmen, hängengebliebene Starts als Fehler markieren, dann verteilen. Zeitbudget bleibt unter maxDuration.
 */
export async function gleicheAb(projektId: string, budgetMs = 35000): Promise<void> {
  const start = Date.now();
  const admin = createAdminClient();
  const zugang = hfZugang();
  const { data: ans } = await admin.from("visu_ansichten").select("id").eq("projekt_id", projektId);
  const ids = (ans ?? []).map((a) => a.id as string);
  if (!ids.length) return;
  const { data } = await admin.from("visu_versionen").select(VERSION_SPALTEN).in("ansicht_id", ids).eq("status", "laeuft").order("gestartet_at");
  for (const v of (data ?? []) as VersionZeile[]) {
    if (Date.now() - start > budgetMs) break;
    if (!v.provider_request_id) {
      // Beansprucht, aber nie abgeschickt (Funktion abgebrochen): nach 5 Minuten aufgeben.
      if (v.gestartet_at && Date.now() - Date.parse(v.gestartet_at) > 5 * 60_000) {
        await admin.from("visu_versionen").update({ status: "fehler", fehler: "Abschicken wurde unterbrochen. Bitte neu rechnen.", fertig_at: new Date().toISOString() }).eq("id", v.id).eq("status", "laeuft");
      }
      continue;
    }
    if (!zugang) break;
    try {
      const r = await mitTimeout(statusUrl(v.provider_request_id), { headers: { Authorization: authHeader(zugang.id, zugang.secret), Accept: "application/json" } }, 8000);
      if (!r.ok) continue;
      await verarbeite(v, leseStatus(await r.json()));
    } catch {
      // nächster Abgleich versucht es erneut
    }
  }
  await verteile();
}

/** Wartende Versionen (noch nicht abgeschickt) verwerfen. */
export async function verwerfeWartende(ansichtIds: string[]): Promise<number> {
  if (!ansichtIds.length) return 0;
  const { data, error } = await createAdminClient()
    .from("visu_versionen").update({ status: "verworfen", fertig_at: new Date().toISOString() })
    .in("ansicht_id", ansichtIds).eq("status", "wartend").select("id");
  if (error) throw new Error(`Abbrechen fehlgeschlagen: ${error.message}`);
  return data?.length ?? 0;
}

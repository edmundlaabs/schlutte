import "server-only";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { istTabelleFehlt } from "@/lib/data/update-mailings";
import { BUCKET, istUuid, pfade } from "@/lib/visu/pfade";
import { vergleicheNatuerlich } from "@/lib/visu/bild";

/**
 * Projekte und Ansichten der App Visu. Lesen mit der Sitzung (RLS: has_app_access('visu')),
 * Schreiben und Storage mit Service-Role; den Zugang prüft die Server Action vorher.
 */

export type ProjektStatus = "entwurf" | "in_arbeit" | "fertig" | "archiviert";

export type ProjektZeile = {
  id: string;
  titel: string;
  kommission_nr: string | null;
  kunde: string | null;
  notiz: string | null;
  presets: Record<string, string | null>;
  modelle: string[];
  status: ProjektStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archiviert_at: string | null;
};

export type ProjektListenEintrag = ProjektZeile & { anzahlAnsichten: number; vorschauUrl: string | null; erstellerName: string | null };

export type AnsichtZeile = {
  id: string;
  projekt_id: string;
  name: string;
  sortierung: number;
  quelle_dateiname: string | null;
  original_path: string;
  bereinigt_path: string | null;
  breite: number | null;
  hoehe: number | null;
  hinweis_en: string | null;
  vorpruefung: unknown;
  presets_override: unknown;
  freigegebene_version_id: string | null;
  created_at: string;
};

const PROJEKT_SPALTEN = "id, titel, kommission_nr, kunde, notiz, presets, modelle, status, created_by, created_at, updated_at, archiviert_at";
const ANSICHT_SPALTEN = "id, projekt_id, name, sortierung, quelle_dateiname, original_path, bereinigt_path, breite, hoehe, hinweis_en, vorpruefung, presets_override, freigegebene_version_id, created_at";
/** Gültigkeit der Signed URLs für Bilder in der App. */
const URL_SEKUNDEN = 60 * 60;

/** Signed URLs für mehrere Pfade (fehlende Dateien → null). */
export async function signierteUrls(pfadListe: string[], sekunden = URL_SEKUNDEN): Promise<Map<string, string>> {
  const eindeutig = [...new Set(pfadListe.filter(Boolean))];
  const karte = new Map<string, string>();
  if (!eindeutig.length) return karte;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUrls(eindeutig, sekunden);
  if (error) return karte;
  for (const e of data ?? []) if (e.path && e.signedUrl && !e.error) karte.set(e.path, e.signedUrl);
  return karte;
}

export async function ladeProjekte(archiv: boolean): Promise<{ projekte: ProjektListenEintrag[]; tabelleFehlt: boolean }> {
  const supabase = await createClient();
  let abfrage = supabase.from("visu_projekte").select(`${PROJEKT_SPALTEN}, visu_ansichten(id, projekt_id, sortierung, name)`).order("updated_at", { ascending: false }).limit(300);
  abfrage = archiv ? abfrage.eq("status", "archiviert") : abfrage.neq("status", "archiviert");
  const { data, error } = await abfrage;
  if (error) {
    if (istTabelleFehlt(error)) return { projekte: [], tabelleFehlt: true };
    throw new Error(`Projekte konnten nicht geladen werden: ${error.message}`);
  }
  const zeilen = (data ?? []) as (ProjektZeile & { visu_ansichten: { id: string; projekt_id: string; sortierung: number; name: string }[] })[];
  const ersteAnsicht = (p: (typeof zeilen)[number]) =>
    [...(p.visu_ansichten ?? [])].sort((a, b) => a.sortierung - b.sortierung || vergleicheNatuerlich(a.name, b.name))[0];
  const urls = await signierteUrls(zeilen.flatMap((p) => { const a = ersteAnsicht(p); return a ? [pfade.originalVorschau(p.id, a.id)] : []; }));
  const namen = await mitarbeiterNamen(zeilen.map((p) => p.created_by));
  return {
    tabelleFehlt: false,
    projekte: zeilen.map(({ visu_ansichten, ...p }) => {
      const a = ersteAnsicht({ ...p, visu_ansichten });
      return {
        ...p,
        modelle: Array.isArray(p.modelle) ? p.modelle : [],
        anzahlAnsichten: visu_ansichten?.length ?? 0,
        vorschauUrl: a ? urls.get(pfade.originalVorschau(p.id, a.id)) ?? null : null,
        erstellerName: p.created_by ? namen.get(p.created_by) ?? null : null,
      };
    }),
  };
}

async function mitarbeiterNamen(ids: (string | null)[]): Promise<Map<string, string>> {
  const eindeutig = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!eindeutig.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("employees").select("id, name").in("id", eindeutig);
  return new Map((data ?? []).map((e) => [e.id as string, (e.name as string) ?? ""]));
}

export type AnsichtMitBild = AnsichtZeile & { vorschauUrl: string | null; originalUrl: string | null };

export async function ladeProjekt(id: string): Promise<{ projekt: ProjektZeile; ansichten: AnsichtMitBild[]; erstellerName: string | null } | null> {
  if (!istUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("visu_projekte").select(PROJEKT_SPALTEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`Projekt konnte nicht geladen werden: ${error.message}`);
  if (!data) return null;
  const { data: ans, error: e2 } = await supabase.from("visu_ansichten").select(ANSICHT_SPALTEN).eq("projekt_id", id);
  if (e2) throw new Error(`Ansichten konnten nicht geladen werden: ${e2.message}`);
  const ansichten = ((ans ?? []) as AnsichtZeile[]).sort((a, b) => a.sortierung - b.sortierung || vergleicheNatuerlich(a.name, b.name));
  const urls = await signierteUrls(ansichten.flatMap((a) => [pfade.originalVorschau(id, a.id), a.original_path]));
  const projekt = data as ProjektZeile;
  const namen = await mitarbeiterNamen([projekt.created_by]);
  return {
    projekt: { ...projekt, modelle: Array.isArray(projekt.modelle) ? projekt.modelle : [] },
    erstellerName: projekt.created_by ? namen.get(projekt.created_by) ?? null : null,
    ansichten: ansichten.map((a) => ({ ...a, vorschauUrl: urls.get(pfade.originalVorschau(id, a.id)) ?? null, originalUrl: urls.get(a.original_path) ?? null })),
  };
}

/** Kommission nachschlagen (ohne Mock-Rückfall: ein falscher Kundenname wäre schlimmer als keiner). */
export async function findeKommission(nr: string): Promise<{ nr: string; kunde: string; projekt: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("commissions").select("commission_number, customer_name, project_name").eq("commission_number", nr).maybeSingle();
  if (error) throw new Error(`Kommission konnte nicht geladen werden: ${error.message}`);
  if (!data) return null;
  return { nr: data.commission_number as string, kunde: (data.customer_name as string) ?? "", projekt: (data.project_name as string) ?? "" };
}

export async function legeProjektAn(e: { titel: string; kommission_nr: string | null; kunde: string | null; notiz: string | null; presets: Record<string, string | null>; modelle: string[] }, employeeId: string | null): Promise<ProjektZeile> {
  const { data, error } = await createAdminClient()
    .from("visu_projekte")
    .insert({ ...e, status: "entwurf", created_by: employeeId })
    .select(PROJEKT_SPALTEN)
    .single();
  if (error) throw new Error(`Projekt konnte nicht angelegt werden: ${error.message}`);
  return data as ProjektZeile;
}

export async function aendereProjekt(id: string, patch: Partial<Pick<ProjektZeile, "titel" | "kommission_nr" | "kunde" | "notiz">>): Promise<void> {
  const { error } = await createAdminClient().from("visu_projekte").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`Projekt konnte nicht gespeichert werden: ${error.message}`);
}

/** Projekt (Service-Role) für Prüfungen in Actions. */
export async function projektFuerSchreiben(id: string): Promise<ProjektZeile | null> {
  if (!istUuid(id)) return null;
  const { data, error } = await createAdminClient().from("visu_projekte").select(PROJEKT_SPALTEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`Projekt konnte nicht geladen werden: ${error.message}`);
  return (data as ProjektZeile) ?? null;
}

export type UploadZiel = { ansichtId: string; original: { pfad: string; token: string }; vorschau: { pfad: string; token: string } };

/** Signed Upload URLs für neue Ansichten (Upload direkt aus dem Browser, nicht durch eine Funktion – 4,5-MB-Grenze). */
export async function erzeugeUploadZiele(projektId: string, anzahl: number): Promise<UploadZiel[]> {
  const speicher = createAdminClient().storage.from(BUCKET);
  const ziele: UploadZiel[] = [];
  for (let i = 0; i < anzahl; i++) {
    const ansichtId = randomUUID();
    const original = pfade.original(projektId, ansichtId);
    const vorschau = pfade.originalVorschau(projektId, ansichtId);
    const [o, v] = await Promise.all([speicher.createSignedUploadUrl(original, { upsert: true }), speicher.createSignedUploadUrl(vorschau, { upsert: true })]);
    if (o.error || v.error || !o.data || !v.data) throw new Error(`Upload konnte nicht vorbereitet werden: ${(o.error ?? v.error)?.message ?? "unbekannt"}`);
    ziele.push({ ansichtId, original: { pfad: original, token: o.data.token }, vorschau: { pfad: vorschau, token: v.data.token } });
  }
  return ziele;
}

/** Gibt es die Datei im Storage? (Liste des Ordners, ein Aufruf je Ansicht.) */
async function dateienImOrdner(projektId: string, ansichtId: string): Promise<{ name: string; groesse: number }[]> {
  const { data, error } = await createAdminClient().storage.from(BUCKET).list(pfade.ordner(projektId, ansichtId), { limit: 1000 });
  if (error) throw new Error(`Speicher konnte nicht gelesen werden: ${error.message}`);
  return (data ?? []).map((d) => ({ name: d.name, groesse: Number((d.metadata as { size?: number } | null)?.size ?? 0) }));
}

/**
 * Ansicht erst anlegen, wenn das Original wirklich im Speicher liegt (keine Zeilen ohne Datei).
 * Danach werden alle Ansichten des Projekts natürlich nach Namen nummeriert (Visu 2 vor Visu 10).
 */
export async function bestaetigeAnsicht(projektId: string, a: { ansichtId: string; name: string; quelleDateiname: string | null; breite: number; hoehe: number }): Promise<void> {
  const dateien = await dateienImOrdner(projektId, a.ansichtId);
  if (!dateien.some((d) => d.name === "original.png" && d.groesse > 0)) throw new Error(`„${a.name}“: Upload ist nicht angekommen. Bitte erneut versuchen.`);
  const admin = createAdminClient();
  const { error } = await admin.from("visu_ansichten").upsert({
    id: a.ansichtId,
    projekt_id: projektId,
    name: a.name,
    quelle_dateiname: a.quelleDateiname,
    original_path: pfade.original(projektId, a.ansichtId),
    breite: a.breite,
    hoehe: a.hoehe,
    sortierung: 0,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`Ansicht konnte nicht gespeichert werden: ${error.message}`);
  await nummeriereNachName(projektId);
  await admin.from("visu_projekte").update({ updated_at: new Date().toISOString() }).eq("id", projektId);
}

async function nummeriereNachName(projektId: string): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("visu_ansichten").select("id, name, sortierung").eq("projekt_id", projektId);
  if (error) throw new Error(`Ansichten konnten nicht sortiert werden: ${error.message}`);
  const sortiert = [...(data ?? [])].sort((x, y) => vergleicheNatuerlich(x.name as string, y.name as string));
  await Promise.all(
    sortiert.map((z, i) => (z.sortierung === (i + 1) * 10 ? null : admin.from("visu_ansichten").update({ sortierung: (i + 1) * 10 }).eq("id", z.id)))
  );
}

export async function ansichtFuerSchreiben(id: string): Promise<AnsichtZeile | null> {
  if (!istUuid(id)) return null;
  const { data, error } = await createAdminClient().from("visu_ansichten").select(ANSICHT_SPALTEN).eq("id", id).maybeSingle();
  if (error) throw new Error(`Ansicht konnte nicht geladen werden: ${error.message}`);
  return (data as AnsichtZeile) ?? null;
}

export async function benenneAnsicht(ansicht: AnsichtZeile, name: string): Promise<void> {
  const { error } = await createAdminClient().from("visu_ansichten").update({ name }).eq("id", ansicht.id);
  // Reihenfolge bleibt: Umbenennen soll eine Ansicht nicht verschieben.
  if (error) throw new Error(`Name konnte nicht gespeichert werden: ${error.message}`);
}

/** Ansicht löschen: erst die Zeile (mit Versionen per Cascade), dann alle Dateien im Ordner. Liefert gelöschte Bytes. */
export async function loescheAnsicht(ansicht: AnsichtZeile): Promise<{ dateien: number; bytes: number }> {
  const admin = createAdminClient();
  const dateien = await dateienImOrdner(ansicht.projekt_id, ansicht.id);
  const { error } = await admin.from("visu_ansichten").delete().eq("id", ansicht.id);
  if (error) throw new Error(`Ansicht konnte nicht gelöscht werden: ${error.message}`);
  if (dateien.length) {
    const ordner = pfade.ordner(ansicht.projekt_id, ansicht.id);
    const { error: e2 } = await admin.storage.from(BUCKET).remove(dateien.map((d) => `${ordner}/${d.name}`));
    if (e2) throw new Error(`Ansicht gelöscht, Dateien aber nicht: ${e2.message}`);
  }
  return { dateien: dateien.length, bytes: dateien.reduce((s, d) => s + d.groesse, 0) };
}

export async function schreibeLog(e: { aktion: "zip" | "geloescht" | "aufbewahrung"; projektId: string | null; details: Record<string, unknown>; nutzerId: string | null; nutzerName: string; anzahl: number; bytes: number }): Promise<void> {
  await createAdminClient().from("visu_log").insert({
    aktion: e.aktion, projekt_id: e.projektId, details: e.details, nutzer_id: e.nutzerId, nutzer_name: e.nutzerName, anzahl: e.anzahl, bytes: e.bytes,
  });
}

// ── Versionen (Anzeige) ──────────────────────────────────────────────────────

export type VersionAnzeige = {
  id: string; ansicht_id: string; nr: number; status: "wartend" | "laeuft" | "fertig" | "fehler" | "verworfen";
  modell: string; modellLabel: string; kosten_usd: number | null; fehler: string | null; qc_status: string | null;
  created_at: string; fertig_at: string | null; vorschauUrl: string | null; ergebnisUrl: string | null;
};

/** Alle Versionen der Ansichten, neueste zuerst, mit Signed URLs für Vorschau und Ergebnis. */
export async function ladeVersionen(ansichtIds: string[]): Promise<VersionAnzeige[]> {
  if (!ansichtIds.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visu_versionen")
    .select("id, ansicht_id, nr, status, modell, parameter, kosten_usd, fehler, qc_status, created_at, fertig_at, ergebnis_path, vorschau_path")
    .in("ansicht_id", ansichtIds)
    .order("nr", { ascending: false });
  if (error) {
    if (istTabelleFehlt(error)) return [];
    throw new Error(`Versionen konnten nicht geladen werden: ${error.message}`);
  }
  const zeilen = data ?? [];
  const urls = await signierteUrls(zeilen.flatMap((v) => [v.vorschau_path as string, v.ergebnis_path as string].filter(Boolean)));
  return zeilen.map((v) => {
    const p = (v.parameter ?? {}) as Record<string, unknown>;
    return {
      id: v.id as string, ansicht_id: v.ansicht_id as string, nr: v.nr as number, status: v.status as VersionAnzeige["status"],
      modell: v.modell as string, modellLabel: typeof p.label === "string" && p.label ? p.label : (v.modell as string),
      kosten_usd: v.kosten_usd === null ? null : Number(v.kosten_usd), fehler: (v.fehler as string) ?? null, qc_status: (v.qc_status as string) ?? null,
      created_at: v.created_at as string, fertig_at: (v.fertig_at as string) ?? null,
      vorschauUrl: v.vorschau_path ? urls.get(v.vorschau_path as string) ?? null : null,
      ergebnisUrl: v.ergebnis_path ? urls.get(v.ergebnis_path as string) ?? null : null,
    };
  });
}

/** Rechen-Einstellungen eines Projekts (Presets, Modelle) und Hinweis einer Ansicht. */
export async function setzeProjektRechnen(id: string, presets: Record<string, string | null>, modelle: string[]): Promise<void> {
  const { error } = await createAdminClient().from("visu_projekte").update({ presets, modelle, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`Projekt konnte nicht gespeichert werden: ${error.message}`);
}

export async function setzeAnsichtHinweis(id: string, hinweis: string | null): Promise<void> {
  const { error } = await createAdminClient().from("visu_ansichten").update({ hinweis_en: hinweis }).eq("id", id);
  if (error) throw new Error(`Hinweis konnte nicht gespeichert werden: ${error.message}`);
}

export async function ansichtenFuerSchreiben(projektId: string, ids: string[] | null): Promise<AnsichtZeile[]> {
  let q = createAdminClient().from("visu_ansichten").select(ANSICHT_SPALTEN).eq("projekt_id", projektId);
  if (ids) q = q.in("id", ids.filter(istUuid));
  const { data, error } = await q;
  if (error) throw new Error(`Ansichten konnten nicht geladen werden: ${error.message}`);
  return ((data ?? []) as AnsichtZeile[]).sort((a, b) => a.sortierung - b.sortierung || vergleicheNatuerlich(a.name, b.name));
}

/** Offene Versionen (wartend/laeuft) eines Projekts zählen. */
export async function offeneVersionen(projektId: string): Promise<number> {
  const admin = createAdminClient();
  const { data: ans } = await admin.from("visu_ansichten").select("id").eq("projekt_id", projektId);
  const ids = (ans ?? []).map((a) => a.id as string);
  if (!ids.length) return 0;
  const { count } = await admin.from("visu_versionen").select("id", { count: "exact", head: true }).in("ansicht_id", ids).in("status", ["wartend", "laeuft"]);
  return count ?? 0;
}

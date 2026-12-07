import { createClient } from "@/lib/supabase/client";
import { hatOffeneOriginale, ladeOriginaleHoch } from "./fotos";
import {
  alleDokumente, BildFehltFehler, blobBytes, blobInfosDesDokuments, geraeteId, holeBlob, holeDokument, loescheDokument,
  getMeta, markiereHochgeladen, setMeta, speichereBlob, speichereDokument, type LokalesDokument,
} from "./db";
import { fordereDauerhaftenSpeicher, precacheShell } from "./sw-register";
import type { ProtokollDoc, RegieDoc } from "../types";
import { leitePfadeAb, pfadFuer, pfadWarnungen, uploadFehlerText } from "../pfade";
import { wendeNtNummernAn, wunschFotosVon } from "../kundenwunsch";
import { berechneAenderungen, fuehreZusammen, type Wahlen } from "../abgleich";
import { berechneRegieAenderungen, fuehreRegieZusammen } from "../regie-abgleich";
import { starteVorgang, type Vorgang } from "../../fortschritt";

export const SYNC_EVENT = "abnahme-sync";
const notify = () => typeof window !== "undefined" && window.dispatchEvent(new Event(SYNC_EVENT));

type ApiFehler = { ok: false; error: string; daten?: Record<string, unknown> };

async function post<T>(url: string, body: unknown): Promise<(T & { ok: true }) | (ApiFehler & { status: number })> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.redirected || res.status === 401) return { ok: false, error: "Bitte erneut anmelden.", status: 401 };
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) return { ok: false, error: json?.error ?? `Fehler ${res.status}`, status: res.status, daten: json ?? undefined };
    return json as T & { ok: true };
  } catch {
    return { ok: false, error: "Keine Verbindung.", status: 0 };
  }
}

export const istOnline = () => typeof navigator === "undefined" || navigator.onLine;

const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Trägt die soeben hochgeladenen Pfade ein (Foto/Objektfoto: 1600 px und Vorschau, Unterschrift, PDF). */
function setzePfade(doc: ProtokollDoc, id: string, gesetzt: Map<string, string>): ProtokollDoc {
  const foto = <T extends { id: string; path: string | null; pathThumb?: string | null }>(f: T): T =>
    gesetzt.has(f.id) || gesetzt.has(`${f.id}:thumb`)
      ? { ...f, path: gesetzt.get(f.id) ?? f.path, pathThumb: gesetzt.get(`${f.id}:thumb`) ?? f.pathThumb ?? null }
      : f;
  return {
    ...doc,
    fotos: doc.fotos.map(foto),
    objektFotos: (doc.objektFotos ?? []).map(foto),
    ...(doc.kundenwuensche ? { kundenwuensche: doc.kundenwuensche.map((w) => ({ ...w, foto: w.foto ? foto(w.foto) : w.foto, ...(w.fotos ? { fotos: w.fotos.map(foto) } : {}) })) } : {}),
    unterschriften: doc.unterschriften.map((u) => (gesetzt.has(u.id) ? { ...u, bildPath: gesetzt.get(u.id)! } : u)),
    pdfPath: gesetzt.get(`pdf:${id}`) ?? doc.pdfPath,
    pdfMailPath: gesetzt.get(`pdfmail:${id}`) ?? doc.pdfMailPath ?? null,
  };
}

/** Bilder und Unterschriften eines Stands, die lokal noch fehlen, über signierte URLs holen (Offline-Nutzung, PDF). */
async function holeBilder(doc: ProtokollDoc, signed: Record<string, string>, v?: Vorgang): Promise<void> {
  const vorhanden = new Set((await blobInfosDesDokuments(doc.id)).map((b) => b.id));
  const holen: { id: string; art: "foto" | "unterschrift"; path: string }[] = [
    ...doc.fotos.filter((f) => f.path).map((f) => ({ id: f.id, art: "foto" as const, path: f.path! })),
    ...(doc.objektFotos ?? []).filter((f) => f.path).map((f) => ({ id: f.id, art: "foto" as const, path: f.path! })),
    ...(doc.kundenwuensche ?? []).flatMap((w) => wunschFotosVon(w)).filter((f) => f.path).map((f) => ({ id: f.id, art: "foto" as const, path: f.path! })),
    ...doc.unterschriften.filter((u) => u.bildPath).map((u) => ({ id: u.id, art: "unterschrift" as const, path: u.bildPath! })),
  ].filter((h) => !vorhanden.has(h.id));
  for (const [i, h] of holen.entries()) {
    v?.anteil(i, holen.length, `Bild ${i + 1} von ${holen.length} wird geladen`);
    const url = signed[h.path];
    if (!url) continue;
    try {
      const blob = await (await fetch(url)).blob();
      await speichereBlob({ id: h.id, docId: doc.id, art: h.art, mime: blob.type, blob, hochgeladen: true });
    } catch {
      /* Bild fehlt lokal; PDF nutzt dann den Platzhalter */
    }
  }
  v?.melde(100);
}

/** „Für Baustelle laden“: Dokument samt Bildern, Vorlagen und Mitarbeiterliste lokal speichern (Regiebericht: auschecken). */
export async function ladeFuerBaustelle(typ: "abnahme" | "regie", id: string, force = false, aussen?: Vorgang): Promise<{ ok: true } | { ok: false; error: string; konflikt?: boolean }> {
  if (aussen) return ladeFuerBaustelleIntern(typ, id, force, aussen);
  const v = starteVorgang(typ === "regie" ? "Regiebericht wird geladen" : "Protokoll wird für die Baustelle geladen", { schritt: "Daten werden abgerufen", dauerMs: 5000 });
  try {
    const r = await ladeFuerBaustelleIntern(typ, id, force, v);
    if (r.ok) v.fertig();
    else v.fehler();
    return r;
  } catch (e) {
    v.fehler();
    throw e;
  }
}

async function ladeFuerBaustelleIntern(typ: "abnahme" | "regie", id: string, force: boolean, v: Vorgang): Promise<{ ok: true } | { ok: false; error: string; konflikt?: boolean }> {
  const deviceId = await geraeteId();
  const res = await post<Record<string, unknown>>("/api/abnahme/laden", { typ, id, deviceId, force });
  if (!res.ok) return { ok: false, error: res.error, konflikt: res.status === 409 };
  v.melde(15, "Vorlagen und Mitarbeiter werden gespeichert");
  await setMeta("me", res.me);
  await setMeta("vorlagen", res.vorlagen);
  await setMeta("employees", res.employees);
  if (Array.isArray(res.pruefpunkteHaeufig)) {
    await setMeta("pruefpunkteHaeufig", res.pruefpunkteHaeufig);
    await setMeta("pruefpunkteHaeufigAt", Date.now());
  }

  if (typ === "abnahme") {
    const doc = res.doc as ProtokollDoc;
    // Bereits hochgeladene Bilder für die Offline-Nutzung holen.
    await holeBilder(doc, (res.signed ?? {}) as Record<string, string>, v.bereich(20, 95));
    v.melde(96, "Wird auf dem Gerät gespeichert");
    const vorhanden = await holeDokument(doc.id);
    await speichereDokument({
      id: doc.id, typ: "abnahme", doc, dirty: false, zustand: "synchronisiert", fehler: "",
      geladenAt: new Date().toISOString(), syncedAt: new Date().toISOString(),
      versand: vorhanden?.versand ?? [], editSeq: (vorhanden?.editSeq ?? 0) + 1,
      basis: klon(doc), konflikt: null, archiv: null,
    });
  } else {
    const { speichereRegieAusServer } = await import("./regie-laden");
    await speichereRegieAusServer(res);
  }
  void fordereDauerhaftenSpeicher();
  void precacheShell();
  notify();
  return { ok: true };
}

let laeuft = false;

type SyncErgebnis = { ok: boolean; error?: string; konflikt?: boolean };
const laufendeSyncs = new Map<string, Promise<SyncErgebnis>>();

/**
 * Sync eines Dokuments: Bilder hochladen → Daten senden → Versand ausführen.
 * Je Dokument läuft höchstens ein Sync gleichzeitig (z. B. Abschluss und „wieder online“ zugleich): Ein zweiter Aufruf
 * bekommt das Ergebnis des laufenden. Sonst lädt ein paralleler Sync dieselben Bilder erneut hoch und scheitert dann
 * am inzwischen abgeschlossenen Protokoll.
 */
export function syncDokument(id: string, v?: Vorgang): Promise<SyncErgebnis> {
  const laufend = laufendeSyncs.get(id);
  if (laufend) return laufend;
  const a = syncAnzeige(v);
  const p = syncDokumentIntern(id, a)
    .then((r) => (a.ende(r.ok), r), (e) => (a.ende(false), Promise.reject(e)))
    .finally(() => laufendeSyncs.delete(id));
  laufendeSyncs.set(id, p);
  return p;
}

/**
 * Fortschritt beim Sync: Mit übergebenem Vorgang (z. B. „Senden“) wird dort gemeldet. Sonst entsteht ein eigener, sobald
 * klar ist, ob Dateien hochzuladen sind: mit Dateien als Karte („Fotos werden hochgeladen“), ohne nur der Balken oben.
 */
function syncAnzeige(aussen?: Vorgang) {
  let eigen: Vorgang | null = null;
  let ziel = aussen;
  return {
    start(dateien: number) {
      if (aussen || eigen) return;
      eigen = starteVorgang(dateien > 0 ? "Fotos und Daten werden hochgeladen" : "Wird synchronisiert", { leise: dateien === 0, dauerMs: 1500 + 1200 * dateien });
      ziel = eigen;
    },
    get v() {
      return ziel;
    },
    ende(ok: boolean) {
      if (!eigen) return;
      if (ok) eigen.fertig();
      else eigen.fehler();
    },
  };
}

async function syncDokumentIntern(id: string, a: ReturnType<typeof syncAnzeige>): Promise<SyncErgebnis> {
  const start = await holeDokument(id);
  if (!start) return { ok: false, error: "Nicht lokal vorhanden." };
  if (!start.dirty && start.zustand === "synchronisiert") {
    // Unterbrochener Original-Upload: weitermachen (online).
    if (start.typ === "abnahme" && istOnline() && (await hatOffeneOriginale(id))) void ladeOriginaleHoch(createClient(), id);
    return { ok: true };
  }
  if (!istOnline()) return { ok: false, error: "Keine Verbindung." };
  // Steht ein Abgleich aus, wird erst nach der Auswahl des Nutzers weiter synchronisiert.
  if (start.konflikt && !start.archiv) return { ok: false, error: "Abgleich nötig.", konflikt: true };

  const supabase = createClient();
  const deviceId = await geraeteId();
  const fehler = async (msg: string) => {
    const cur = await holeDokument(id);
    if (cur) await speichereDokument({ ...cur, zustand: "fehler", fehler: msg });
    notify();
    return { ok: false as const, error: msg };
  };

  // 1. Bilder und PDF hochladen
  // Originale (volle Auflösung) folgen erst nach den Daten, einzeln im Hintergrund (ladeOriginaleHoch).
  const blobs = (await blobInfosDesDokuments(id)).filter((b) => !b.hochgeladen && b.art !== "original");
  const gesetzt = new Map<string, string>();
  const abgeschlossen = start.doc.status === "abgeschlossen";
  a.start(blobs.length);
  const upV = a.v?.bereich(0, 80);
  for (const [i, b] of blobs.entries()) {
    upV?.anteil(i, blobs.length, `${b.art === "pdf" ? "PDF" : b.art === "unterschrift" ? "Unterschrift" : "Foto"} wird hochgeladen (${i + 1} von ${blobs.length})`);
    const path = pfadFuer(id, b.art, b.id, start.typ);
    // Inhalt einzeln und sicher lesen: Nie eine leere Datei hochladen, wenn Safari den Inhalt verloren hat.
    let bytes: Uint8Array;
    try {
      const lokal = await holeBlob(b.id);
      if (!lokal) continue;
      bytes = await blobBytes(lokal);
    } catch (e) {
      if (!(e instanceof BildFehltFehler)) throw e;
      console.error("Lokales Bild nicht lesbar, wird nicht hochgeladen", b.id, e);
      if (b.art === "pdf") return fehler("Das PDF ist auf diesem Gerät nicht mehr lesbar. Bitte die Seite neu laden und erneut synchronisieren.");
      // Offene Unterschrift: lieber neu unterschreiben lassen als ohne Unterschrift speichern. Nach dem Abschluss
      // steckt die Unterschrift bereits im PDF; die Daten sollen trotzdem auf den Server.
      if (b.art === "unterschrift" && !abgeschlossen) return fehler("Eine Unterschrift ist auf diesem Gerät nicht mehr lesbar. Bitte neu unterschreiben.");
      continue; // Foto/Vorschau: ohne dieses Bild weiter (es bleibt ohne Pfad), statt eine leere Datei abzulegen
    }
    const up = await supabase.storage.from("abnahme").upload(path, new Blob([bytes as BlobPart], { type: b.mime }), { contentType: b.mime || undefined, upsert: true });
    if (up.error) return fehler(uploadFehlerText(up.error.message, b.art, (up.error as { statusCode?: string | number }).statusCode));
    await markiereHochgeladen(b.id);
    gesetzt.set(b.id, path);
    upV?.anteil(i + 1, blobs.length);
  }
  a.v?.melde(82, "Daten werden gespeichert");

  // 2. Pfade in das aktuelle Dokument eintragen (inzwischen evtl. bearbeitet) und Snapshot senden
  const cur = await holeDokument(id);
  if (!cur) return { ok: false, error: "Dokument fehlt." };
  const snapshotSeq = cur.editSeq;
  let payloadDoc = cur.doc;
  if (cur.typ === "abnahme") {
    // Pfade bereits hochgeladener Blobs nachtragen, die ein früher abgebrochener Sync nicht mehr eintragen konnte.
    const nachgetragen = leitePfadeAb(cur.doc as ProtokollDoc, id, await blobInfosDesDokuments(id), gesetzt);
    if (nachgetragen > 0) console.warn(`Sync: ${nachgetragen} Speicherpfad(e) aus bereits hochgeladenen Dateien nachgetragen.`);
    payloadDoc = setzePfade(cur.doc, id, gesetzt);
  } else {
    const { regiePfadeSetzen } = await import("./regie-laden");
    payloadDoc = regiePfadeSetzen(cur.doc, gesetzt);
  }
  const res = await post<{ rev: number; ntNummern?: Record<string, number>; ntHoechste?: number; entknuepft?: string[] }>("/api/abnahme/sync", {
    typ: cur.typ, deviceId, baseRev: payloadDoc.rev, doc: cur.typ === "abnahme" ? payloadDoc : undefined, regie: cur.typ === "regie" ? payloadDoc : undefined,
    archiv: cur.archiv ?? undefined,
  });
  if (!res.ok) {
    // Der Server-Stand weicht vom letzten gemeinsamen Stand ab: nichts überschreiben, Abgleich anbieten.
    if (res.status === 409 && res.daten?.konflikt) {
      const d = (await holeDokument(id)) ?? cur;
      const konflikt = { server: res.daten.serverDoc, signed: (res.daten.signed ?? {}) as Record<string, string>, erkanntAt: new Date().toISOString() };
      await speichereDokument({ ...d, zustand: "konflikt", fehler: "Abgleich nötig: zwischenzeitlich geändert.", konflikt } as LokalesDokument);
      notify();
      return { ok: false, error: "Abgleich nötig.", konflikt: true };
    }
    return fehler(res.error);
  }

  // 3. Lokal übernehmen; bei Änderungen während des Syncs bleibt das Dokument „dirty“
  const neu = (await holeDokument(id)) ?? cur;
  const unveraendert = neu.editSeq === snapshotSeq;
  const merged = { ...neu, doc: { ...neu.doc, rev: res.rev } } as LokalesDokument;
  if (neu.typ === "abnahme" && merged.typ === "abnahme") {
    // 1.13.0: vom Server bestätigte NT-Nummern übernehmen (vorläufige werden endgültig oder ersetzt).
    merged.doc = wendeNtNummernAn(setzePfade(merged.doc, id, gesetzt), res.ntNummern ?? {}, res.ntHoechste);
    payloadDoc = wendeNtNummernAn(payloadDoc as ProtokollDoc, res.ntNummern ?? {}, res.ntHoechste);
  }
  let regieHinweis = "";
  if (neu.typ === "regie" && merged.typ === "regie") {
    const { regiePfadeSetzen } = await import("./regie-laden");
    merged.doc = regiePfadeSetzen(merged.doc, gesetzt);
    // 1.18.0: Mängel, die inzwischen in einem anderen Regiebericht stehen, hat der Server entknüpft (Text bleibt).
    const weg = new Set(res.entknuepft ?? []);
    if (weg.size) {
      const lose = <T extends RegieDoc>(d: T): T => ({ ...d, zeilen: d.zeilen.map((z) => (weg.has(z.id) ? { ...z, behebungId: null } : z)) });
      merged.doc = lose(merged.doc);
      payloadDoc = lose(payloadDoc as RegieDoc);
      regieHinweis = `Hinweis: ${weg.size} übernommene(r) Mangel ist schon in einem anderen Regiebericht oder nicht mehr in der Mängelliste – die Zeile bleibt, die Verknüpfung zur Mängelliste wurde entfernt.`;
    }
  }
  // Hinweis (kein Blockieren): Fotos/Unterschriften ohne Speicherpfad, z. B. weil die Datei lokal fehlt.
  const warnungen = merged.typ === "abnahme" ? pfadWarnungen(merged.doc) : null;
  if (warnungen && (warnungen.fotos > 0 || warnungen.unterschriften > 0)) console.warn("Sync: Einträge ohne Speicherpfad", warnungen);
  const hinweis = warnungen && (warnungen.fotos > 0 || warnungen.unterschriften > 0)
    ? `Hinweis: ${warnungen.unterschriften > 0 ? `${warnungen.unterschriften} Unterschrift(en)` : ""}${warnungen.unterschriften > 0 && warnungen.fotos > 0 ? " und " : ""}${warnungen.fotos > 0 ? `${warnungen.fotos} Foto(s)` : ""} ohne Speicherpfad – bitte Büro informieren.`
    : regieHinweis;
  await speichereDokument({
    ...merged,
    basis: klon({ ...payloadDoc, rev: res.rev }), konflikt: null, archiv: null,
    dirty: !unveraendert,
    zustand: unveraendert ? "synchronisiert" : "lokal",
    fehler: hinweis,
    syncedAt: new Date().toISOString(),
    editSeq: neu.editSeq,
  } as LokalesDokument);
  notify();

  // 4. Vorgemerkte Mails (nur nach erfolgreichem Sync)
  a.v?.melde(92, "Vorgemerkte E-Mails werden gesendet");
  const { fuehreVersandAus } = await import("./versand");
  await fuehreVersandAus(id);

  // 5. Originale (volle Auflösung) einzeln im Hintergrund; Fehler hier machen den Sync nicht ungültig.
  if (cur.typ === "abnahme") void ladeOriginaleHoch(supabase, id);
  return { ok: true };
}

/** Prüfpunkt-Vorschläge (häufigste Texte aller Protokolle) höchstens stündlich beim Sync auffrischen; offline bleibt die letzte Liste. */
async function aktualisierePruefpunktVorschlaege(): Promise<void> {
  const zuletzt = (await getMeta<number>("pruefpunkteHaeufigAt")) ?? 0;
  if (Date.now() - zuletzt < 60 * 60 * 1000) return;
  try {
    const res = await fetch("/api/abnahme/pruefpunkte-haeufig");
    if (!res.ok || res.redirected) return;
    const json = (await res.json().catch(() => null)) as { ok?: boolean; liste?: unknown } | null;
    if (!json?.ok || !Array.isArray(json.liste)) return;
    await setMeta("pruefpunkteHaeufig", json.liste);
    await setMeta("pruefpunkteHaeufigAt", Date.now());
  } catch {
    /* offline oder Fehler: alte Liste bleibt */
  }
}

export async function syncAlle(v?: Vorgang): Promise<void> {
  if (laeuft || !istOnline()) return;
  laeuft = true;
  try {
    const dokumente = await alleDokumente();
    const offen = dokumente.filter((d) => !(d.konflikt && !d.archiv) && (d.dirty || d.zustand !== "synchronisiert")); // Abgleich wartet
    for (const [i, d] of offen.entries()) {
      v?.melde((i / offen.length) * 100, `Dokument ${i + 1} von ${offen.length}`);
      await syncDokument(d.id, v?.bereich((i / offen.length) * 100, ((i + 1) / offen.length) * 100));
    }
    if (dokumente.some((d) => d.typ === "abnahme")) await aktualisierePruefpunktVorschlaege();
  } finally {
    laeuft = false;
  }
}

/** Lokale Kopie entfernen (nur wenn synchronisiert). */
export async function entferneLokal(id: string): Promise<{ ok: boolean; error?: string }> {
  const d = await holeDokument(id);
  if (d && (d.dirty || d.zustand !== "synchronisiert")) return { ok: false, error: "Noch nicht synchronisiert." };
  if (await hatOffeneOriginale(id)) return { ok: false, error: "Originale der Fotos sind noch nicht hochgeladen." };
  await loescheDokument(id);
  notify();
  return { ok: true };
}

/** Synchronisiert und entfernt die lokale Kopie (Gerätewechsel). */
export async function gibFrei(typ: "abnahme" | "regie", id: string): Promise<{ ok: boolean; error?: string }> {
  const sync = await syncDokument(id);
  if (!sync.ok) return sync;
  // Es gibt kein Auschecken mehr: nach dem Sync genügt es, die lokale Kopie zu entfernen.
  void typ;
  return entferneLokal(id);
}

/** Lokale Kopie verwerfen, auch wenn nicht synchronisiert (z. B. auf dem Server gelöscht). */
export async function verwerfeLokal(id: string): Promise<void> {
  await loescheDokument(id);
  notify();
}

/**
 * Wendet die Auswahl des Nutzers an: Tablet- und Server-Stand werden zusammengeführt, beide Stände für das Archiv
 * vorgemerkt, danach wird synchronisiert. `ganzerTabletStand`: den Tablet-Stand unverändert übernehmen
 * (bei bereits abgeschlossenem Dokument, dessen PDF schon aus dem Tablet-Stand entstand).
 */
export async function wendeAbgleichAn(id: string, wahlen: Wahlen, ganzerTabletStand = false): Promise<{ ok: boolean; error?: string }> {
  const d = await holeDokument(id);
  if (!d || !d.konflikt) return { ok: false, error: "Kein Abgleich offen." };
  if (d.typ === "abnahme") {
    const lokal = d.doc;
    const server = d.konflikt!.server as ProtokollDoc;
    const w = ganzerTabletStand ? Object.fromEntries(berechneAenderungen(d.basis, lokal, server).map((a) => [a.key, "lokal" as const])) : wahlen;
    const merged = fuehreZusammen(d.basis, lokal, server, w);
    await holeBilder(merged, d.konflikt!.signed);
    await speichereDokument({
      ...d, doc: merged, basis: klon(server), konflikt: null, archiv: { tablet: klon(lokal), server: klon(server) },
      dirty: true, zustand: "lokal", fehler: "", editSeq: d.editSeq + 1,
    });
  } else {
    const lokal = d.doc;
    const server = d.konflikt!.server as RegieDoc;
    const w = ganzerTabletStand ? Object.fromEntries(berechneRegieAenderungen(d.basis, lokal, server).map((a) => [a.key, "lokal" as const])) : wahlen;
    const merged = fuehreRegieZusammen(d.basis, lokal, server, w);
    // Kundenunterschrift des Servers lokal bereitstellen (für PDF/Anzeige), falls sie dort entstand und hier fehlt.
    const sigId = `${id}-sig`;
    const url = merged.unterschriftPath ? d.konflikt!.signed[merged.unterschriftPath] : undefined;
    if (url && !(await blobInfosDesDokuments(id)).some((b) => b.id === sigId)) {
      try {
        const blob = await (await fetch(url)).blob();
        await speichereBlob({ id: sigId, docId: id, art: "unterschrift", mime: blob.type, blob, hochgeladen: true });
      } catch {
        /* Unterschrift fehlt lokal */
      }
    }
    await speichereDokument({
      ...d, doc: merged, basis: klon(server), konflikt: null, archiv: { tablet: klon(lokal), server: klon(server) },
      dirty: true, zustand: "lokal", fehler: "", editSeq: d.editSeq + 1,
    });
  }
  notify();
  return syncDokument(id);
}

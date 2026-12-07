import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { ProtokollDoc, RegieDoc } from "../types.ts";
import type { RegieStandArchiv, StandArchiv } from "../staende.ts";

/**
 * Lokaler Speicher der Begehung (IndexedDB). Jede Eingabe wird sofort geschrieben.
 * - docs:  komplettes Dokument + Sync-Zustand
 * - blobs: Fotos (JPEG) und Unterschriften (PNG), bis sie hochgeladen sind
 * - meta:  Gerät-ID, angemeldeter Nutzer, Vorlagen, Mitarbeiterliste
 */

export type SyncZustand = "lokal" | "synchronisiert" | "fehler" | "konflikt";

export type VersandVormerkung = { an: string; kopie: string; schluessel: string };

export type LokalesDokument =
  | {
      id: string;
      typ: "abnahme";
      doc: ProtokollDoc;
      dirty: boolean;
      zustand: SyncZustand;
      fehler: string;
      geladenAt: string;
      syncedAt: string | null;
      versand: VersandVormerkung[];
      /** Zähler jeder lokalen Änderung (erkennt Änderungen während eines laufenden Syncs). */
      editSeq: number;
      /** Letzter gemeinsamer Stand mit dem Server (beim Laden/Sync). Grundlage des Abgleichs; fehlt bei älteren Kopien. */
      basis?: ProtokollDoc | null;
      /** Server-Stand, der beim Sync von der Basis abwich: Abgleich steht aus. */
      konflikt?: { server: ProtokollDoc; signed: Record<string, string>; erkanntAt: string } | null;
      /** Beide Stände vor dem Abgleich; wird mit dem nächsten Sync archiviert. */
      archiv?: StandArchiv | null;
    }
  | {
      id: string;
      typ: "regie";
      doc: RegieDoc;
      dirty: boolean;
      zustand: SyncZustand;
      fehler: string;
      geladenAt: string;
      syncedAt: string | null;
      versand: VersandVormerkung[];
      /** Zähler jeder lokalen Änderung (erkennt Änderungen während eines laufenden Syncs). */
      editSeq: number;
      basis?: RegieDoc | null;
      konflikt?: { server: RegieDoc; signed: Record<string, string>; erkanntAt: string } | null;
      archiv?: RegieStandArchiv | null;
    };

/**
 * art: „foto“ = 1600-px-Variante (PDF/Anzeige, Blob-ID = Foto-ID); „thumb“ = Vorschau (ID `<foto>:thumb`);
 * „original“ = volle Auflösung (ID `<foto>:orig`), wird erst nach den Daten im Hintergrund hochgeladen.
 */
export type LokalerBlob = { id: string; docId: string; art: "foto" | "unterschrift" | "pdf" | "thumb" | "original"; mime: string; blob: Blob; hochgeladen: boolean };

/** Angaben zu einem lokalen Bild ohne dessen Inhalt (für Listen, ohne alle Bilder in den Speicher zu laden). */
export type BlobInfo = Omit<LokalerBlob, "blob">;

/**
 * So liegt ein Bild in IndexedDB: der Inhalt als ArrayBuffer (`bytes`). Ältere Einträge haben noch `blob`.
 * Hintergrund: Safari (iPad) legt Blobs in IndexedDB als eigene Dateien ab, die verloren gehen können. Ein solcher Blob
 * lässt sich dann nicht mehr lesen („NotFoundError“) oder wird beim Hochladen still als leere Datei (0 Byte) gesendet.
 * Ein ArrayBuffer liegt direkt im Datensatz und hat dieses Problem nicht.
 */
type GespeicherterBlob = BlobInfo & { bytes?: ArrayBuffer; blob?: Blob };

/** Bild ist leer oder nicht mehr lesbar (Safari hat den Inhalt verloren). */
export class BildFehltFehler extends Error {
  readonly blobId: string;
  constructor(blobId: string, grund: string) {
    super(`Bild ${blobId} ist auf diesem Gerät nicht mehr lesbar (${grund}).`);
    this.name = "BildFehltFehler";
    this.blobId = blobId;
  }
}

const info = ({ bytes: _b, blob: _bl, ...rest }: GespeicherterBlob): BlobInfo => (void _b, void _bl, rest);

function auslesen(g: GespeicherterBlob): LokalerBlob {
  const blob = g.bytes ? new Blob([g.bytes], { type: g.mime }) : (g.blob ?? new Blob([], { type: g.mime }));
  return { ...info(g), blob };
}

/**
 * Liest den Inhalt eines lokalen Bilds sicher aus. Wirft `BildFehltFehler`, wenn er leer oder nicht lesbar ist,
 * damit nie eine leere Datei hochgeladen wird.
 */
export async function blobBytes(b: Pick<LokalerBlob, "id" | "blob">): Promise<Uint8Array> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await b.blob.arrayBuffer());
  } catch (e) {
    throw new BildFehltFehler(b.id, e instanceof Error ? e.name || e.message : "unlesbar");
  }
  if (bytes.byteLength === 0) throw new BildFehltFehler(b.id, "leer");
  return bytes;
}

export const thumbId = (fotoId: string) => `${fotoId}:thumb`;
export const originalId = (fotoId: string) => `${fotoId}:orig`;

export type Meta = {
  me: { id: string | null; name: string } | null;
  vorlagen: unknown[];
  employees: { id: string; name: string }[];
};

interface Schema extends DBSchema {
  docs: { key: string; value: LokalesDokument };
  blobs: { key: string; value: GespeicherterBlob; indexes: { docId: string } };
  meta: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

export function db(): Promise<IDBPDatabase<Schema>> {
  if (!dbPromise) {
    dbPromise = openDB<Schema>("schlutte-abnahme", 1, {
      upgrade(d) {
        d.createObjectStore("docs", { keyPath: "id" });
        const blobs = d.createObjectStore("blobs", { keyPath: "id" });
        blobs.createIndex("docId", "docId");
        d.createObjectStore("meta");
      },
    });
  }
  return dbPromise;
}

/** Regieberichte von vor 1.18.0 haben in den Zeilen kein `behebungId`: beim Lesen auf null setzen. */
function normalisiere<T extends LokalesDokument | undefined>(d: T): T {
  if (!d || d.typ !== "regie" || !Array.isArray(d.doc?.zeilen) || d.doc.zeilen.every((z) => z.behebungId !== undefined)) return d;
  return { ...d, doc: { ...d.doc, zeilen: d.doc.zeilen.map((z) => ({ ...z, behebungId: z.behebungId ?? null })) } };
}
export async function alleDokumente(): Promise<LokalesDokument[]> {
  return (await (await db()).getAll("docs")).map(normalisiere);
}
export async function holeDokument(id: string): Promise<LokalesDokument | undefined> {
  return normalisiere(await (await db()).get("docs", id));
}
export async function speichereDokument(d: LokalesDokument): Promise<void> {
  await (await db()).put("docs", d);
}
export async function loescheDokument(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(["docs", "blobs"], "readwrite");
  await tx.objectStore("docs").delete(id);
  const keys = await tx.objectStore("blobs").index("docId").getAllKeys(id);
  for (const k of keys) await tx.objectStore("blobs").delete(k);
  await tx.done;
}

/** Speichert ein Bild lokal. Der Inhalt wird als ArrayBuffer abgelegt (siehe `GespeicherterBlob`); leere Bilder werden abgelehnt. */
export async function speichereBlob(b: LokalerBlob): Promise<void> {
  const bytes = await blobBytes(b);
  const { blob: _blob, ...rest } = b;
  void _blob;
  const eintrag: GespeicherterBlob = { ...rest, bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
  await (await db()).put("blobs", eintrag);
}
/** Ändert nur den Upload-Vermerk, ohne den Inhalt neu zu lesen oder zu schreiben. */
export async function markiereHochgeladen(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction("blobs", "readwrite");
  const g = await tx.store.get(id);
  if (g) await tx.store.put({ ...g, hochgeladen: true });
  await tx.done;
}
export async function holeBlob(id: string): Promise<LokalerBlob | undefined> {
  const g = await (await db()).get("blobs", id);
  return g ? auslesen(g) : undefined;
}
export async function loescheBlob(id: string): Promise<void> {
  const d = await db();
  await d.delete("blobs", id);
  // Varianten desselben Fotos mit entfernen (existieren sie nicht, ist das ein No-op).
  await d.delete("blobs", thumbId(id));
  await d.delete("blobs", originalId(id));
}
/** Angaben zu allen lokalen Bildern eines Dokuments, ohne Inhalt (Datensatz für Datensatz, schont den Speicher). */
export async function blobInfosDesDokuments(docId: string): Promise<BlobInfo[]> {
  const out: BlobInfo[] = [];
  const tx = (await db()).transaction("blobs");
  for await (const c of tx.store.index("docId").iterate(docId)) out.push(info(c.value));
  await tx.done;
  return out;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get("meta", key)) as T | undefined;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await db()).put("meta", value, key);
}

/** Zufällige, geräteeigene ID für den Checkout (bleibt in IndexedDB). */
export async function geraeteId(): Promise<string> {
  const vorhanden = await getMeta<string>("deviceId");
  if (vorhanden) return vorhanden;
  const neu = crypto.randomUUID();
  await setMeta("deviceId", neu);
  return neu;
}

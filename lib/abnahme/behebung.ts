import { maengelVon, relevantePositionen } from "./logic.ts";
import type { ProtokollDoc, Verantwortlich } from "./types.ts";

/**
 * Behebungsliste: alle Punkte eines abgeschlossenen Protokolls im Status „Mangel“, „fehlt“ und „nicht prüfbar“.
 * Das Protokoll selbst bleibt gesperrt; Zuordnung (intern/extern) und „behoben“ stehen in `abnahme_behebung`.
 */
export type BehebungArt = "mangel" | "fehlt" | "nicht_pruefbar";

export type BehebungPunkt = {
  punktKey: string;
  positionId: string;
  pruefpunktId: string | null;
  /** Mangel-Datensatz (für Fotos). Bei Altschlüsseln „Position|Prüfpunkt“ null – dann gilt der erste Mangel des Punkts. */
  mangelId: string | null;
  art: BehebungArt;
  raum: string;
  titel: string;
  bemerkung: string;
  frist: string;
  verantwortlich: Verantwortlich | null;
  firma: string;
  behobenAt: string | null;
  sort: number;
  /** Zeilen-ID in `abnahme_behebung` (fehlt bei frisch abgeleiteten Punkten). */
  id?: string;
  /** Mitarbeiter, der „behoben“ gesetzt hat. */
  behobenVon?: string | null;
};

/** Nachher-Foto einer Zeile der Mängelliste (seit 1.12.0, Tabelle `abnahme_behebung_fotos`). */
export type BehebungFoto = {
  id: string;
  behebungId: string;
  path: string;
  pathThumb: string | null;
  pathOriginal: string | null;
  breite: number;
  hoehe: number;
  aufgenommenAt: string;
  /** Gesetzt, wenn „behoben“ zurückgenommen wurde: bleibt gespeichert, wird aber nicht mehr angezeigt. */
  verworfenAt: string | null;
};

/** Speicherorte eines Nachher-Fotos (Bucket „abnahme“): unter dem Protokoll, damit Dateiübersicht und ZIP es finden. */
export function behebungFotoPfade(protokollId: string, fotoId: string): { path: string; pathThumb: string; pathOriginal: string } {
  const b = `protokoll/${protokollId}/behebung/${fotoId}`;
  return { path: `${b}.jpg`, pathThumb: `${b}.thumb.jpg`, pathOriginal: `${b}.orig.jpg` };
}

/** Prüft, dass ein vom Gerät gemeldeter Pfad wirklich zu diesem Protokoll und Foto gehört (Server-Aktion). */
export function istBehebungFotoPfad(protokollId: string, fotoId: string, pfad: string | null | undefined): boolean {
  if (!pfad) return true;
  const p = behebungFotoPfade(protokollId, fotoId);
  return pfad === p.path || pfad === p.pathThumb || pfad === p.pathOriginal;
}

export function rowZuBehebungFoto(r: Record<string, unknown>): BehebungFoto {
  const t = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id: t(r.id), behebungId: t(r.behebung_id), path: t(r.path), pathThumb: t(r.path_thumb) || null, pathOriginal: t(r.path_original) || null,
    breite: Number(r.breite ?? 0), hoehe: Number(r.hoehe ?? 0), aufgenommenAt: t(r.aufgenommen_at), verworfenAt: t(r.verworfen_at) || null,
  };
}

/** Sichtbare Nachher-Fotos einer Zeile (ohne verworfene), älteste zuerst. */
export const nachherFotosVon = (fotos: readonly BehebungFoto[], behebungId: string | undefined): BehebungFoto[] =>
  behebungId ? fotos.filter((f) => f.behebungId === behebungId && !f.verworfenAt).sort((a, b) => a.aufgenommenAt.localeCompare(b.aufgenommenAt)) : [];

/** Bedingung für „behoben“: mindestens ein Nachher-Foto und ein Mitarbeiter. Liefert den Grund oder null. */
export function behebenFehlt(eingabe: { behobenVon: string | null | undefined; fotos: readonly unknown[] }): string | null {
  if (eingabe.fotos.length === 0 && !eingabe.behobenVon) return "Bitte ein Nachher-Foto aufnehmen und „Behoben von“ wählen.";
  if (eingabe.fotos.length === 0) return "Bitte mindestens ein Nachher-Foto aufnehmen.";
  if (!eingabe.behobenVon) return "Bitte „Behoben von“ wählen.";
  return null;
}

/**
 * Schlüssel einer Zeile der Behebungsliste (eindeutig je Protokoll):
 * - `Position|Prüfpunkt` für den ersten (bis 1.11 einzigen) Mangel eines Punkts und für „nicht prüfbar“ – so bleiben alle
 *   bestehenden Zeilen samt Stand (behoben, verantwortlich, Firma) gültig;
 * - `Position|Prüfpunkt|MangelId` für jeden weiteren Mangel am selben Punkt (seit 1.12.0).
 */
export const punktKey = (positionId: string, pruefpunktId: string | null, mangelId?: string | null): string =>
  `${positionId}|${pruefpunktId ?? ""}${mangelId ? `|${mangelId}` : ""}`;

/** Zerlegt einen Schlüssel (alt: zwei Teile, neu: drei Teile). */
export function zerlegePunktKey(key: string): { positionId: string; pruefpunktId: string | null; mangelId: string | null } {
  const [positionId = "", pruef = "", mangel = ""] = key.split("|");
  return { positionId, pruefpunktId: pruef || null, mangelId: mangel || null };
}

/** Mangel-ID einer Zeile: aus dem Schlüssel, sonst (Altschlüssel) der erste Mangel des Punkts. */
export function mangelIdFuer(doc: ProtokollDoc, p: Pick<BehebungPunkt, "positionId" | "pruefpunktId" | "mangelId">): string | null {
  if (p.mangelId) return p.mangelId;
  return maengelVon(doc, { positionId: p.positionId, pruefpunktId: p.pruefpunktId })[0]?.id ?? null;
}

const ARTEN = new Set(["mangel", "fehlt", "nicht_pruefbar"]);

/** Leitet die Punkte aus dem Protokoll ab (Reihenfolge: Raum, Position, Prüfpunkt). */
export function baueBehebungsPunkte(doc: ProtokollDoc): BehebungPunkt[] {
  const raumSort = new Map(doc.raeume.map((r) => [r.id, r.sort]));
  const raumName = new Map(doc.raeume.map((r) => [r.id, `${r.etage.trim() ? `${r.etage.trim()} · ` : ""}${r.name}`]));
  const pos = relevantePositionen(doc).sort((a, b) => (raumSort.get(a.raumId ?? "") ?? 1e9) - (raumSort.get(b.raumId ?? "") ?? 1e9) || a.sort - b.sort);
  const out: BehebungPunkt[] = [];
  const nimm = (p: (typeof pos)[number], k: (typeof pos)[number]["pruefpunkte"][number] | null, status: string) => {
    if (!ARTEN.has(status)) return;
    // Seit 1.12.0 kann ein Punkt mehrere Mängel haben: je Mangel eine Zeile (der erste mit dem bisherigen Schlüssel).
    const liste = status === "nicht_pruefbar" ? [] : maengelVon(doc, { positionId: p.id, pruefpunktId: k?.id ?? null });
    const zeilen = liste.length ? liste : [undefined];
    zeilen.forEach((m, i) => {
      const standard = /^(fehlt|missing)$/i.test((m?.text ?? "").trim());
      const basisTitel = `${p.nr ? `${p.nr} ` : ""}${p.titel}${k ? ` – ${k.textDe}` : ""}`.trim();
      out.push({
        punktKey: punktKey(p.id, k?.id ?? null, i > 0 ? m!.id : null), positionId: p.id, pruefpunktId: k?.id ?? null, mangelId: m?.id ?? null,
        art: status as BehebungArt,
        raum: raumName.get(p.raumId ?? "") ?? "", titel: zeilen.length > 1 ? `${basisTitel} (${i + 1}/${zeilen.length})` : basisTitel,
        bemerkung: standard ? "" : m?.text ?? (k?.bemerkung ?? p.bemerkung ?? ""), frist: m?.frist ?? "",
        verantwortlich: m?.verantwortlich ?? (status === "nicht_pruefbar" ? null : "intern"), firma: m?.verantwortlichFirma ?? "", behobenAt: null, sort: out.length,
      });
    });
  };
  for (const p of pos) {
    if (p.pruefpunkte.length === 0) nimm(p, null, p.status);
    else for (const k of p.pruefpunkte) nimm(p, k, k.status);
  }
  return out;
}

export type BehebungGruppen<T extends BehebungPunkt = BehebungPunkt> = { intern: T[]; extern: T[]; offen: T[] };

/** Gruppiert nach Verantwortlich; „offen“ = noch nicht zugeordnet. Nicht prüfbare Punkte sind nie zugeordnet (kein Mangel). */
export function gruppiereBehebung<T extends BehebungPunkt>(punkte: T[]): BehebungGruppen<T> {
  const g: BehebungGruppen<T> = { intern: [], extern: [], offen: [] };
  for (const p of punkte) (p.verantwortlich === "intern" ? g.intern : p.verantwortlich === "extern" ? g.extern : g.offen).push(p);
  return g;
}

export const anzahlOffen = (punkte: BehebungPunkt[]): number => punkte.filter((p) => !p.behobenAt).length;

// ─── Datenbankzeilen ─────────────────────────────────────────────────────────

type Row = Record<string, unknown>;
const nn = (s: string): string | null => (s.trim() === "" ? null : s.trim());
const s = (v: unknown): string => (typeof v === "string" ? v : "");

export function punktZuRow(protokollId: string, p: BehebungPunkt): Row {
  return {
    protokoll_id: protokollId, punkt_key: p.punktKey, art: p.art, raum: nn(p.raum), titel: p.titel, bemerkung: nn(p.bemerkung),
    frist: nn(p.frist), verantwortlich: p.verantwortlich, firma: nn(p.firma), sort: p.sort,
  };
}

export function rowZuPunkt(r: Row): BehebungPunkt {
  const k = zerlegePunktKey(s(r.punkt_key));
  return {
    punktKey: s(r.punkt_key), positionId: k.positionId, pruefpunktId: k.pruefpunktId, mangelId: k.mangelId,
    art: r.art === "fehlt" ? "fehlt" : r.art === "nicht_pruefbar" ? "nicht_pruefbar" : "mangel",
    raum: s(r.raum), titel: s(r.titel), bemerkung: s(r.bemerkung), frist: s(r.frist),
    // Ohne Zuordnung gilt Mangel/fehlt als „intern“ (nur Anzeige, die Zeile wird nicht verändert); extern wird bewusst gesetzt.
    verantwortlich: r.verantwortlich === "extern" ? "extern" : r.verantwortlich === "intern" || r.art !== "nicht_pruefbar" ? "intern" : null,
    firma: s(r.firma), behobenAt: typeof r.behoben_at === "string" ? r.behoben_at : null, sort: Number(r.sort ?? 0),
    ...(s(r.id) ? { id: s(r.id) } : {}), behobenVon: s(r.behoben_von) || null,
  };
}

// ─── Ansicht der Mängelliste (Server → Client) ──────────────────────────────

/** Foto für Raster und Lightbox: kurzlebige Signed URLs (Vorschau/Original). */
export type AnsichtFoto = { id: string; vorschau: string | null; original: string | null; breite: number; hoehe: number };

export type BehebungZeile = BehebungPunkt & {
  /** Fotos des Mangels aus der Abnahme (Vorher). */
  vorher: AnsichtFoto[];
  /** Nachher-Fotos (ohne verworfene). */
  nachher: AnsichtFoto[];
  behobenVonName: string;
};

/** Höchstens `max` Miniaturen, der Rest als „+n“. */
export function miniaturen<T>(fotos: readonly T[], max = 3): { zeigen: T[]; mehr: number } {
  return { zeigen: fotos.slice(0, max), mehr: Math.max(0, fotos.length - max) };
}

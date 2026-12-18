import { naechsteNr } from "./edit.ts";
import type { Bezug, Mangel, Verantwortlich, Position, ProtokollDoc, Pruefpunkt, PruefStatus, Raum, Unterschrift } from "./types.ts";

/** Fachlogik der Begehung – rein, ohne Browser; die UI ruft nur diese Funktionen auf. */

export type ItemRef = { positionId: string; pruefpunktId: string | null };

export function relevantePositionen(doc: ProtokollDoc, raumId?: string | null): Position[] {
  return doc.positionen.filter((p) => p.relevant && (raumId === undefined || p.raumId === raumId));
}

/**
 * Nummern der abnahmerelevanten Positionen, die auf Kulanz ausgeführt werden (seit 1.16.0), in der Reihenfolge des
 * Protokolls (Raum, dann Position). Leer = keine Zusammenfassungszeile in PDF und Online-Protokoll.
 */
export function kulanzNummern(doc: Pick<ProtokollDoc, "positionen" | "raeume">): string[] {
  const raumSort = new Map(doc.raeume.map((r) => [r.id, r.sort]));
  return doc.positionen
    .filter((p) => p.relevant && p.kulanz === true)
    .sort((a, b) => (raumSort.get(a.raumId ?? "") ?? -1) - (raumSort.get(b.raumId ?? "") ?? -1) || a.sort - b.sort)
    .map((p) => p.nr.trim() || "–");
}

/** Status einer Position aus ihren Prüfpunkten (ohne Prüfpunkte: eigener Status). Rangfolge: fehlt > Mangel > offen > nicht prüfbar > i. O. */
export function positionStatus(pos: Position): PruefStatus {
  if (pos.pruefpunkte.length === 0) return pos.status;
  const s = pos.pruefpunkte.map((k) => k.status);
  if (s.includes("fehlt")) return "fehlt";
  if (s.includes("mangel")) return "mangel";
  if (s.includes("offen")) return "offen";
  if (s.every((x) => x === "nicht_pruefbar")) return "nicht_pruefbar";
  return "io";
}

function mitStatus(pos: Position): Position {
  return { ...pos, status: positionStatus(pos) };
}

/** Erster Mangel eines Punkts (bis 1.11 gab es genau einen je Position/Prüfpunkt). */
export function findeMangel(doc: ProtokollDoc, ref: ItemRef): Mangel | undefined {
  return maengelVon(doc, ref)[0];
}

/** Alle Mängel (bzw. „fehlt“-Einträge) eines Punkts, nach Nummer sortiert. Seit 1.12.0 sind mehrere je Prüfpunkt möglich. */
export function maengelVon(doc: ProtokollDoc, ref: ItemRef): Mangel[] {
  return doc.maengel
    .filter((m) => m.positionId === ref.positionId && (m.pruefpunktId ?? null) === (ref.pruefpunktId ?? null))
    .sort((a, b) => a.sort - b.sort);
}

function neueMangelNr(doc: ProtokollDoc): number {
  return doc.maengel.reduce((n, m) => Math.max(n, m.sort), -1) + 1;
}

function mitItemStatus(doc: ProtokollDoc, ref: ItemRef, status: PruefStatus): ProtokollDoc {
  return {
    ...doc,
    positionen: doc.positionen.map((p) => {
      if (p.id !== ref.positionId) return p;
      if (ref.pruefpunktId === null) return mitStatus({ ...p, status });
      return mitStatus({ ...p, pruefpunkte: p.pruefpunkte.map((k) => (k.id === ref.pruefpunktId ? { ...k, status } : k)) });
    }),
  };
}

/** Status, die einen Mangel-Eintrag (Bemerkung, Frist, Fotos) haben: Mangel und „fehlt“. */
export type MangelArt = "mangel" | "fehlt";
export const istOffenerPunktStatus = (s: PruefStatus): s is MangelArt => s === "mangel" || s === "fehlt";

/** Setzt i. O. / nicht prüfbar / offen. Ein vorhandener Mangel wird entfernt; die IDs seiner Fotos werden zurückgegeben. */
export function setzeStatus(
  doc: ProtokollDoc,
  ref: ItemRef,
  status: Exclude<PruefStatus, MangelArt>
): { doc: ProtokollDoc; entfernteFotos: string[] } {
  // Alle Mängel des Punkts entfallen (seit 1.12.0 können es mehrere sein).
  const ids = new Set(maengelVon(doc, ref).map((m) => m.id));
  let next = mitItemStatus(doc, ref, status);
  const entfernte = next.fotos.filter((f) => ids.has(f.mangelId)).map((f) => f.id);
  if (ids.size) {
    next = { ...next, maengel: next.maengel.filter((m) => !ids.has(m.id)), fotos: next.fotos.filter((f) => !ids.has(f.mangelId)) };
  }
  return { doc: next, entfernteFotos: entfernte };
}

/**
 * Legt einen Mangel (oder „fehlt“) an oder aktualisiert ihn. Beim Mangel ist die Bemerkung Pflicht, bei „fehlt“ optional;
 * ohne Text wird „Fehlt“ / „Missing“ gespeichert (die Datenbank verlangt einen nicht-leeren Text).
 * `eingabe.id`: bestehenden Mangel genau dieser ID ändern bzw. – wenn es ihn noch nicht gibt – einen weiteren Mangel mit
 * dieser ID anlegen (seit 1.12.0: mehrere Mängel je Prüfpunkt). Ohne ID wird wie bisher der erste Mangel geändert.
 */
export function setzeMangel(
  doc: ProtokollDoc,
  ref: ItemRef,
  eingabe: { id?: string; text: string; frist: string; verantwortlich?: Verantwortlich | null; verantwortlichFirma?: string },
  art: MangelArt = "mangel"
): ProtokollDoc {
  let text = eingabe.text.trim();
  if (!text && art === "mangel") throw new Error("Bei einem Mangel ist eine Bemerkung Pflicht.");
  if (!text) text = doc.sprache === "en" ? "Missing" : "Fehlt";
  const pos = doc.positionen.find((p) => p.id === ref.positionId);
  if (!pos) throw new Error("Position nicht gefunden.");
  const vorhanden = eingabe.id ? maengelVon(doc, ref).find((m) => m.id === eingabe.id) : findeMangel(doc, ref);
  // Verantwortlich nur setzen, wenn angegeben (ältere Aufrufer lassen den Wert unberührt).
  const verantw: Partial<Mangel> = eingabe.verantwortlich === undefined ? {} : {
    verantwortlich: eingabe.verantwortlich,
    verantwortlichFirma: eingabe.verantwortlich === "extern" ? (eingabe.verantwortlichFirma ?? "").trim() : "",
  };
  const maengel: Mangel[] = vorhanden
    ? doc.maengel.map((m) => (m.id === vorhanden.id ? { ...m, text, frist: eingabe.frist, ...verantw } : m))
    : [
        ...doc.maengel,
        {
          id: eingabe.id ?? crypto.randomUUID(), raumId: pos.raumId, positionId: ref.positionId, pruefpunktId: ref.pruefpunktId,
          sort: neueMangelNr(doc), text, frist: eingabe.frist, erledigtAt: null, ...verantw,
        },
      ];
  return mitItemStatus({ ...doc, maengel }, ref, art);
}

/**
 * Löscht einen Mangel (oder „fehlt“-Eintrag) samt Fotos. Die Position bzw. der Prüfpunkt geht zurück auf „offen“.
 * Alle Zähler, die Mängelliste, das PDF und die Online-Ansicht werden aus den Daten abgeleitet und ändern sich damit mit.
 */
export function loescheMangel(doc: ProtokollDoc, mangelId: string): { doc: ProtokollDoc; entfernteFotos: string[] } {
  const m = doc.maengel.find((x) => x.id === mangelId);
  if (!m) throw new Error("Mangel nicht gefunden.");
  const entfernte = doc.fotos.filter((f) => f.mangelId === m.id).map((f) => f.id);
  let next: ProtokollDoc = { ...doc, maengel: doc.maengel.filter((x) => x.id !== m.id), fotos: doc.fotos.filter((f) => f.mangelId !== m.id) };
  // Gibt es am Punkt noch weitere Mängel, bleibt der Status; sonst zurück auf „offen“.
  const ref = m.positionId ? { positionId: m.positionId, pruefpunktId: m.pruefpunktId } : null;
  if (ref && maengelVon(next, ref).length === 0) next = mitItemStatus(next, ref, "offen");
  return { doc: next, entfernteFotos: entfernte };
}

export type OffenerPunkt = { ref: ItemRef; position: Position; pruefpunkt: Pruefpunkt | null };

/** Alle noch nicht geprüften Punkte (Status „offen“) abnahmerelevanter Positionen, in Raum- und Positionsreihenfolge. */
export function offenePunkte(doc: ProtokollDoc): OffenerPunkt[] {
  const reihe = new Map(doc.raeume.map((r) => [r.id, r.sort]));
  const pos = relevantePositionen(doc).sort((a, b) => (reihe.get(a.raumId ?? "") ?? 1e9) - (reihe.get(b.raumId ?? "") ?? 1e9) || a.sort - b.sort);
  const out: OffenerPunkt[] = [];
  for (const p of pos) {
    if (p.pruefpunkte.length === 0) {
      if (p.status === "offen") out.push({ ref: { positionId: p.id, pruefpunktId: null }, position: p, pruefpunkt: null });
    } else {
      for (const k of p.pruefpunkte) if (k.status === "offen") out.push({ ref: { positionId: p.id, pruefpunktId: k.id }, position: p, pruefpunkt: k });
    }
  }
  return out;
}

/**
 * Nächste noch nicht geprüfte Position (Status „offen“) in Anzeigereihenfolge (Etagen → Räume → Positionen).
 * Ohne `positionId` beginnt die Suche am Anfang von `raumId`, mit `positionId` hinter dieser Position. Danach folgen die
 * übrigen Räume, zuletzt – umlaufend – die Positionen davor. Liefert null, wenn nichts mehr offen ist. Rein lesend.
 */
export function naechsterOffenerPunkt(doc: ProtokollDoc, raumId: string, positionId?: string): { raumId: string; positionId: string } | null {
  const raeume = raumReihenfolge(doc);
  const start = Math.max(0, raeume.findIndex((r) => r.id === raumId));
  const reihe: { raumId: string; pos: Position }[] = [];
  for (const r of raeume) {
    for (const p of relevantePositionen(doc, r.id).sort((a, b) => a.sort - b.sort)) reihe.push({ raumId: r.id, pos: p });
  }
  let von = reihe.findIndex((e) => e.raumId === (raeume[start]?.id ?? raumId));
  if (positionId) {
    const i = reihe.findIndex((e) => e.pos.id === positionId);
    if (i >= 0) von = i + 1;
  }
  if (von < 0) von = 0;
  const geordnet = [...reihe.slice(von), ...reihe.slice(0, von)];
  const treffer = geordnet.find((e) => e.pos.id !== positionId && positionStatus(e.pos) === "offen");
  return treffer ? { raumId: treffer.raumId, positionId: treffer.pos.id } : null;
}

/** Art eines Mangel-Eintrags: aus dem Status seiner Position bzw. seines Prüfpunkts. */
export function mangelArt(doc: ProtokollDoc, m: Mangel): MangelArt {
  const pos = doc.positionen.find((p) => p.id === m.positionId);
  if (!pos) return "mangel";
  const st = m.pruefpunktId ? pos.pruefpunkte.find((k) => k.id === m.pruefpunktId)?.status : pos.status;
  return st === "fehlt" ? "fehlt" : "mangel";
}

/** „Alle Positionen im Raum i. O.“ – Positionen/Prüfpunkte mit Mangel oder „fehlt“ bleiben unberührt. */
export function raumAlleIo(doc: ProtokollDoc, raumId: string): ProtokollDoc {
  return setzeMehrere(doc, relevantePositionen(doc, raumId).map((p) => p.id), "io");
}

/** Mehrere Positionen gemeinsam setzen (i. O. oder nicht prüfbar); Mängel und „fehlt“ bleiben bestehen. */
export function setzeMehrere(doc: ProtokollDoc, positionIds: string[], status: "io" | "nicht_pruefbar"): ProtokollDoc {
  const ids = new Set(positionIds);
  const mangelRefs = new Set(doc.maengel.map((m) => `${m.positionId}|${m.pruefpunktId}`));
  const geschuetzt = (s: PruefStatus) => istOffenerPunktStatus(s);
  return {
    ...doc,
    positionen: doc.positionen.map((p) => {
      if (!ids.has(p.id) || !p.relevant) return p;
      if (p.pruefpunkte.length === 0) {
        return mangelRefs.has(`${p.id}|null`) || geschuetzt(p.status) ? p : mitStatus({ ...p, status });
      }
      return mitStatus({
        ...p,
        pruefpunkte: p.pruefpunkte.map((k) => (mangelRefs.has(`${p.id}|${k.id}`) || geschuetzt(k.status) ? k : { ...k, status })),
      });
    }),
  };
}

export type Fortschritt = { gesamt: number; offen: number; io: number; mangel: number; fehlt: number; nichtPruefbar: number };

export function fortschritt(positionen: Position[]): Fortschritt {
  const f: Fortschritt = { gesamt: positionen.length, offen: 0, io: 0, mangel: 0, fehlt: 0, nichtPruefbar: 0 };
  for (const p of positionen) {
    const s = positionStatus(p);
    if (s === "offen") f.offen++;
    else if (s === "io") f.io++;
    else if (s === "mangel") f.mangel++;
    else if (s === "fehlt") f.fehlt++;
    else f.nichtPruefbar++;
  }
  return f;
}

export function findeUnterschrift(doc: ProtokollDoc, bezug: Bezug, bezugId: string | null): Unterschrift | undefined {
  return doc.unterschriften.find((u) => u.bezug === bezug && (u.bezugId ?? null) === (bezugId ?? null));
}

/**
 * 1.27.2: Datum, das unter einer Unterschrift gezeigt wird (PDF, Online-Link). Es gilt nur ein Datum je Protokoll: das
 * Abschlussdatum bzw. das von Hand eingetragene Abnahme-Datum. Der echte Unterschriftszeitpunkt bleibt gespeichert und
 * dient nur noch als Rückfall (Entwurf ohne Datum).
 */
export function unterschriftDatum(doc: Pick<ProtokollDoc, "abgeschlossenAt" | "abnahmeAm">, u: Pick<Unterschrift, "zeitpunkt">): string {
  return doc.abgeschlossenAt ?? doc.abnahmeAm ?? u.zeitpunkt;
}

/** Ändert nur den Zeitpunkt einer vorhandenen Unterschrift (1.26.3: Datum anpassen); ohne Unterschrift unverändert. */
export function setzeUnterschriftZeit(doc: ProtokollDoc, bezug: Bezug, bezugId: string | null, zeitpunkt: string): ProtokollDoc {
  const u = findeUnterschrift(doc, bezug, bezugId);
  if (!u) return doc;
  return { ...doc, unterschriften: doc.unterschriften.map((x) => (x.id === u.id ? { ...x, zeitpunkt } : x)) };
}

/** Ersetzt die Unterschrift gleichen Bezugs; liefert die ID der ersetzten (zum Löschen des Bildes). */
export function setzeUnterschrift(
  doc: ProtokollDoc,
  u: Omit<Unterschrift, "bildPath" | "zeitpunkt"> & { zeitpunkt?: string }
): { doc: ProtokollDoc; ersetzt: string | null } {
  const alt = findeUnterschrift(doc, u.bezug, u.bezugId);
  const neu: Unterschrift = { ...u, bildPath: null, zeitpunkt: u.zeitpunkt ?? new Date().toISOString() };
  return {
    doc: { ...doc, unterschriften: [...doc.unterschriften.filter((x) => x.id !== alt?.id), neu] },
    ersetzt: alt?.id ?? null,
  };
}

/** Positionen mit Mangel oder „fehlt“ (offene Punkte). Eigene Unterschriften dazu gibt es seit 1.8.0 nicht mehr. */
export function maengelPositionen(doc: ProtokollDoc): Position[] {
  return relevantePositionen(doc).filter((p) => istOffenerPunktStatus(positionStatus(p)));
}

/** Abschluss: alles geprüft, Mängel mit Bemerkung, Ort, genau zwei Schlussunterschriften (Kunde/Abnehmer und Mitarbeiter). */
export function kannAbschliessen(doc: ProtokollDoc): { ok: boolean; gruende: string[] } {
  const gruende: string[] = [];
  const offen = relevantePositionen(doc).filter((p) => positionStatus(p) === "offen").length;
  if (offen > 0) gruende.push(`${offen} Position${offen === 1 ? "" : "en"} noch nicht geprüft`);
  // „fehlt“ braucht keine Bemerkung; nur echte Mängel.
  if (doc.maengel.some((m) => !m.text.trim() && mangelArt(doc, m) === "mangel")) gruende.push("Ein Mangel hat keine Bemerkung");
  if (!findeUnterschrift(doc, "schluss_kunde", null)) gruende.push("Unterschrift Kunde / Abnehmer fehlt");
  if (!findeUnterschrift(doc, "schluss_mitarbeiter", null)) gruende.push("Unterschrift Mitarbeiter fehlt");
  if (!doc.ort.trim()) gruende.push("Ort fehlt");
  return { ok: gruende.length === 0, gruende };
}

// ─── Gliederung nach Etage (nur Begehung) ───────────────────────────────────────

export type EtagenGruppe = { key: string; etage: string | null; raeume: Raum[] };

/**
 * Räume nach Etage gruppiert: Etage getrimmt, Groß-/Kleinschreibung zusammengeführt. Reihenfolge der Etagen = erstes
 * Vorkommen in `doc.raeume` (nach `sort`); Räume ohne Etage am Ende (`etage: null`). Der Etagenname ist die
 * Schreibweise des ersten Vorkommens.
 */
export function raeumeNachEtage(doc: ProtokollDoc): EtagenGruppe[] {
  const sortiert = [...doc.raeume].sort((a, b) => a.sort - b.sort);
  const gruppen = new Map<string, EtagenGruppe>();
  const ohne: Raum[] = [];
  for (const r of sortiert) {
    const name = r.etage.trim();
    if (!name) {
      ohne.push(r);
      continue;
    }
    const key = name.toLocaleLowerCase("de");
    const g = gruppen.get(key);
    if (g) g.raeume.push(r);
    else gruppen.set(key, { key, etage: name, raeume: [r] });
  }
  const liste = [...gruppen.values()];
  if (ohne.length) liste.push({ key: "", etage: null, raeume: ohne });
  return liste;
}

/** Angezeigte Raumreihenfolge der Begehung (Etagen nacheinander); Grundlage für „Nächster Raum“ und Wischen. */
export const raumReihenfolge = (doc: ProtokollDoc): Raum[] => raeumeNachEtage(doc).flatMap((g) => g.raeume);

export const STATUS_LABEL: Record<"de" | "en", Record<PruefStatus, string>> = {
  de: { offen: "offen", io: "i. O.", mangel: "Mangel", fehlt: "fehlt", nicht_pruefbar: "nicht prüfbar" },
  en: { offen: "open", io: "OK", mangel: "Defect", fehlt: "missing", nicht_pruefbar: "not testable" },
};

// ─── Eigene Positionen und Prüfpunkte (nachträglich, auch auf der Baustelle) ────

/** Kennzeichen selbst angelegter Positionen (Profacto-Positionen haben ein anderes Artikelkürzel). */
export const MANUELL = "manuell";
export const istManuell = (p: Position) => p.artikel === MANUELL;

export function fuegePositionHinzu(
  doc: ProtokollDoc,
  raumId: string,
  eingabe: { titel: string; menge?: string; einheit?: string; langtext?: string; vorlageId?: string | null; pruefpunkte?: { de: string; en?: string }[]; kulanz?: boolean }
): ProtokollDoc {
  const titel = eingabe.titel.trim();
  if (!titel) throw new Error("Bitte einen Titel eingeben.");
  if (!doc.raeume.some((r) => r.id === raumId)) throw new Error("Raum nicht gefunden.");
  const nr = naechsteNr(doc);
  const pos: Position = {
    id: crypto.randomUUID(), raumId, sort: doc.positionen.reduce((n, p) => Math.max(n, p.sort), -1) + 1, nr,
    menge: (eingabe.menge ?? "").trim(), einheit: (eingabe.einheit ?? "").trim(), artikel: MANUELL, titel,
    langtext: (eingabe.langtext ?? "").trim(), relevant: true, vorlageId: eingabe.vorlageId ?? null, status: "offen", bemerkung: "",
    pruefpunkte: (eingabe.pruefpunkte ?? [])
      .filter((k) => k.de.trim())
      .map((k, i) => ({ id: crypto.randomUUID(), sort: i, textDe: k.de.trim(), textEn: (k.en ?? "").trim() || k.de.trim(), status: "offen" as const, bemerkung: "" })),
    kulanz: eingabe.kulanz === true,
  };
  return { ...doc, positionen: [...doc.positionen, mitStatus(pos)] };
}

/** Zusätzlicher Prüfpunkt an einer Position. Hat die Position schon einen Mangel als Ganzes, wird abgelehnt. */
export function fuegePruefpunktHinzu(doc: ProtokollDoc, positionId: string, textDe: string, textEn = ""): ProtokollDoc {
  const text = textDe.trim();
  if (!text) throw new Error("Bitte einen Text für den Prüfpunkt eingeben.");
  const pos = doc.positionen.find((p) => p.id === positionId);
  if (!pos) throw new Error("Position nicht gefunden.");
  if (pos.pruefpunkte.length === 0 && findeMangel(doc, { positionId, pruefpunktId: null })) {
    throw new Error("Diese Position hat schon einen Mangel als Ganzes. Bitte zuerst den Mangel zurücksetzen.");
  }
  // Eine bisher als Ganzes geprüfte Position (i. O./nicht prüfbar) behält diesen Status für den neuen Punkt nicht:
  // der neue Prüfpunkt ist „offen“.
  const k = { id: crypto.randomUUID(), sort: pos.pruefpunkte.reduce((n, x) => Math.max(n, x.sort), -1) + 1, textDe: text, textEn: textEn.trim() || text, status: "offen" as const, bemerkung: "" };
  return { ...doc, positionen: doc.positionen.map((p) => (p.id === positionId ? mitStatus({ ...p, pruefpunkte: [...p.pruefpunkte, k] }) : p)) };
}

export function entfernePruefpunkt(doc: ProtokollDoc, positionId: string, pruefpunktId: string): { doc: ProtokollDoc; entfernteFotos: string[] } {
  const ids = new Set(maengelVon(doc, { positionId, pruefpunktId }).map((m) => m.id));
  const entfernte = doc.fotos.filter((f) => ids.has(f.mangelId)).map((f) => f.id);
  return {
    entfernteFotos: entfernte,
    doc: {
      ...doc,
      maengel: doc.maengel.filter((m) => !ids.has(m.id)),
      fotos: doc.fotos.filter((f) => !ids.has(f.mangelId)),
      // Objektfotos des Prüfpunkts bleiben an der Position (wie „on delete set null“ in der Datenbank).
      ...(doc.objektFotos ? { objektFotos: doc.objektFotos.map((f) => (f.pruefpunktId === pruefpunktId ? { ...f, pruefpunktId: null } : f)) } : {}),
      positionen: doc.positionen.map((p) => (p.id === positionId ? mitStatus({ ...p, pruefpunkte: p.pruefpunkte.filter((k) => k.id !== pruefpunktId) }) : p)),
    },
  };
}

/** Entfernt eine Position (auch aus dem Import) samt Mängeln, Fotos und Unterschriften. */
export function entfernePosition(doc: ProtokollDoc, positionId: string): { doc: ProtokollDoc; entfernteBilder: string[] } {
  const pos = doc.positionen.find((p) => p.id === positionId);
  if (!pos) throw new Error("Position nicht gefunden.");
  const mangelIds = new Set(doc.maengel.filter((m) => m.positionId === positionId).map((m) => m.id));
  const fotos = doc.fotos.filter((f) => mangelIds.has(f.mangelId)).map((f) => f.id);
  const sigs = doc.unterschriften.filter((u) => u.bezug === "position" && u.bezugId === positionId).map((u) => u.id);
  const objekt = (doc.objektFotos ?? []).filter((f) => f.positionId === positionId).map((f) => f.id);
  return {
    entfernteBilder: [...fotos, ...sigs, ...objekt],
    doc: {
      ...doc,
      objektFotos: (doc.objektFotos ?? []).filter((f) => f.positionId !== positionId),
      positionen: doc.positionen.filter((p) => p.id !== positionId).map((p, i) => ({ ...p, sort: i })),
      maengel: doc.maengel.filter((m) => !mangelIds.has(m.id)),
      fotos: doc.fotos.filter((f) => !mangelIds.has(f.mangelId)),
      unterschriften: doc.unterschriften.filter((u) => !sigs.includes(u.id)),
    },
  };
}

/**
 * Entfernt einen Raum samt aller seiner Positionen (auch ausgeblendeter), Prüfpunkte, Mängel, Fotos und Unterschriften
 * (Raum- und Positions-Unterschriften). Gibt die IDs der zu löschenden lokalen Bilder zurück.
 */
export function entferneRaum(doc: ProtokollDoc, raumId: string): { doc: ProtokollDoc; entfernteBilder: string[]; positionen: number } {
  if (!doc.raeume.some((r) => r.id === raumId)) throw new Error("Raum nicht gefunden.");
  const posIds = new Set(doc.positionen.filter((p) => p.raumId === raumId).map((p) => p.id));
  const mangelIds = new Set(doc.maengel.filter((m) => m.raumId === raumId || (m.positionId && posIds.has(m.positionId))).map((m) => m.id));
  const fotos = doc.fotos.filter((f) => mangelIds.has(f.mangelId)).map((f) => f.id);
  const sigIds = doc.unterschriften
    .filter((u) => (u.bezug === "raum" && u.bezugId === raumId) || (u.bezug === "position" && u.bezugId && posIds.has(u.bezugId)))
    .map((u) => u.id);
  const objekt = (doc.objektFotos ?? []).filter((f) => posIds.has(f.positionId)).map((f) => f.id);
  return {
    entfernteBilder: [...fotos, ...sigIds, ...objekt],
    positionen: posIds.size,
    doc: {
      ...doc,
      objektFotos: (doc.objektFotos ?? []).filter((f) => !posIds.has(f.positionId)),
      raeume: doc.raeume.filter((r) => r.id !== raumId).map((r, i) => ({ ...r, sort: i })),
      // Kundenwünsche bleiben erhalten; nur der Raumbezug entfällt.
      ...(doc.kundenwuensche ? { kundenwuensche: doc.kundenwuensche.map((w) => (w.raumId === raumId ? { ...w, raumId: null } : w)) } : {}),
      positionen: doc.positionen.filter((p) => !posIds.has(p.id)),
      maengel: doc.maengel.filter((m) => !mangelIds.has(m.id)),
      fotos: doc.fotos.filter((f) => !mangelIds.has(f.mangelId)),
      unterschriften: doc.unterschriften.filter((u) => !sigIds.includes(u.id)),
    },
  };
}

/**
 * Objektfotos einer Position. Ohne `pruefpunktId`-Argument: alle Fotos der Position. Mit `null`: nur die Fotos an der
 * Position selbst (ohne Prüfpunkt oder mit nicht mehr vorhandenem Prüfpunkt). Mit ID: nur die Fotos dieses Prüfpunkts.
 */
export function objektFotosVon(doc: ProtokollDoc, positionId: string, pruefpunktId?: string | null) {
  const alle = (doc.objektFotos ?? []).filter((f) => f.positionId === positionId);
  if (pruefpunktId === undefined) return alle;
  if (pruefpunktId) return alle.filter((f) => f.pruefpunktId === pruefpunktId);
  const punkte = new Set(doc.positionen.find((p) => p.id === positionId)?.pruefpunkte.map((k) => k.id) ?? []);
  return alle.filter((f) => !f.pruefpunktId || !punkte.has(f.pruefpunktId));
}

/** Fügt ein Objektfoto an einer Position (optional an einem ihrer Prüfpunkte) hinzu; das Bild selbst liegt als Blob lokal. */
export function fuegeObjektFotoHinzu(doc: ProtokollDoc, positionId: string, foto: { id: string; breite: number; hoehe: number }, pruefpunktId: string | null = null): ProtokollDoc {
  const pos = doc.positionen.find((p) => p.id === positionId);
  if (!pos) throw new Error("Position nicht gefunden.");
  if (pruefpunktId && !pos.pruefpunkte.some((k) => k.id === pruefpunktId)) throw new Error("Prüfpunkt nicht gefunden.");
  return {
    ...doc,
    objektFotos: [
      ...(doc.objektFotos ?? []),
      { id: foto.id, positionId, pruefpunktId, path: null, breite: foto.breite, hoehe: foto.hoehe, aufgenommenAt: new Date().toISOString() },
    ],
  };
}

/**
 * Dupliziert eine Position direkt darunter im selben Raum: nächste freie N-Nummer, Titel/Menge/Einheit/Beschreibung und
 * alle Prüfpunkt-Texte werden kopiert; Status, Mängel, Fotos und Bemerkungen nicht. Liefert die ID der Kopie.
 */
export function duplizierePosition(doc: ProtokollDoc, positionId: string): { doc: ProtokollDoc; neuId: string } {
  const i = doc.positionen.findIndex((p) => p.id === positionId);
  if (i < 0) throw new Error("Position nicht gefunden.");
  const alt = doc.positionen[i];
  const neuId = crypto.randomUUID();
  const kopie: Position = mitStatus({
    ...alt, id: neuId, nr: naechsteNr(doc), artikel: MANUELL, vorlageId: alt.vorlageId, relevant: true, status: "offen", bemerkung: "",
    pruefpunkte: alt.pruefpunkte.map((k, j) => ({ id: crypto.randomUUID(), sort: j, textDe: k.textDe, textEn: k.textEn, status: "offen" as const, bemerkung: "" })),
  });
  const liste = [...doc.positionen.slice(0, i + 1), kopie, ...doc.positionen.slice(i + 1)].map((p, k) => ({ ...p, sort: k }));
  return { doc: { ...doc, positionen: liste }, neuId };
}

export function entferneObjektFoto(doc: ProtokollDoc, fotoId: string): ProtokollDoc {
  return { ...doc, objektFotos: (doc.objektFotos ?? []).filter((f) => f.id !== fotoId) };
}

/** Ändert Nr., Titel, Menge, Einheit und Beschreibung einer Position (Status, Prüfpunkte und Mängel bleiben). */
export function aenderePositionDaten(
  doc: ProtokollDoc,
  positionId: string,
  daten: { nr: string; titel: string; menge: string; einheit: string; langtext: string; kulanz?: boolean }
): ProtokollDoc {
  const titel = daten.titel.trim();
  if (!titel) throw new Error("Bitte einen Titel eingeben.");
  if (!doc.positionen.some((p) => p.id === positionId)) throw new Error("Position nicht gefunden.");
  return {
    ...doc,
    positionen: doc.positionen.map((p) =>
      p.id === positionId ? { ...p, nr: daten.nr.trim(), titel, menge: daten.menge.trim(), einheit: daten.einheit.trim(), langtext: daten.langtext.trim(), ...(daten.kulanz !== undefined ? { kulanz: daten.kulanz } : {}) } : p
    ),
  };
}

/** Verschiebt eine Position innerhalb ihres Raums um eine Stelle nach oben (-1) oder unten (1); nur sichtbare Positionen zählen. */
export function verschiebePositionInRaum(doc: ProtokollDoc, positionId: string, richtung: -1 | 1): ProtokollDoc {
  const pos = doc.positionen.find((p) => p.id === positionId);
  if (!pos) return doc;
  const nachbarn = doc.positionen.filter((p) => p.raumId === pos.raumId && p.relevant);
  const i = nachbarn.findIndex((p) => p.id === positionId);
  const ziel = nachbarn[i + richtung];
  if (i < 0 || !ziel) return doc;
  const liste = [...doc.positionen];
  const a = liste.findIndex((p) => p.id === positionId);
  const b = liste.findIndex((p) => p.id === ziel.id);
  [liste[a], liste[b]] = [liste[b], liste[a]];
  return { ...doc, positionen: liste.map((p, k) => ({ ...p, sort: k })) };
}

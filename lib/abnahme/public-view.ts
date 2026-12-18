import type { Mangel, Position, ProtokollDoc, PruefStatus, Raum, Unterschrift } from "./types.ts";
import { fortschritt, findeUnterschrift, kulanzNummern, mangelArt, objektFotosVon, positionStatus, relevantePositionen, unterschriftDatum, type MangelArt } from "./logic.ts";
import { pfadOriginal, pfadVorschau } from "./foto-pfade.ts";
import { abnahmeArtVon, protokollTitel, rolleEn, zeigeGrabnerordner } from "./abschluss-daten.ts";
import { nachtraegeFuerKunde } from "./nachtraege-kunde.ts";

/**
 * Reduziertes Datenmodell der öffentlichen Seite. Enthält nur, was auch im PDF steht – keine IDs von Mitarbeitern,
 * keine E-Mail-Adressen, keine Speicherpfade (Bilder kommen als kurzlebige Signed URLs).
 */
export type PublicFoto = { id: string; vorschau: string | null; original: string | null; breite: number; hoehe: number; caption: string };
export type PublicMangel = { nr: string; art: MangelArt; raum: string; position: string; pruefpunkt: string; text: string; frist: string; erledigt: boolean; fotos: PublicFoto[] };
export type PublicPruefpunkt = { text: string; status: PruefStatus; fotos: PublicFoto[] };
export type PublicPosition = {
  nr: string; titel: string; menge: string; einheit: string; langtext: string; bemerkung: string;
  status: PruefStatus; pruefpunkte: PublicPruefpunkt[]; fotos: PublicFoto[];
  /** Seit 1.16.0: auf Kulanz ausgeführt. */
  kulanz: boolean;
};
/** Seit 1.13.0: Nachtrag für den Kunden – nur NT-Nummer, Beschreibung, Bezug und Fotos (Whitelist, nachtraege-kunde.ts). */
export type PublicNachtrag = { nr: string; text: string; bezug: string; fotos: PublicFoto[] };
export type PublicSignatur = { name: string; rolle: string; zeitpunkt: string; bild: string | null; titel: string };
export type PublicRaum = {
  id: string; name: string; etage: string; material: string; bemerkung: string;
  zaehler: { gesamt: number; io: number; mangel: number; fehlt: number; nichtPruefbar: number; offen: number };
  positionen: PublicPosition[]; ausgeblendet: PublicPosition[];
};
export type PublicModell = {
  sprache: "de" | "en"; version: number; kommission: string; kunde: string; projekt: string; titel: string; ort: string;
  datum: string | null; mitarbeiter: string; teilnehmer: { name: string; rolle: string }[]; bemerkung: string;
  /** Seit 1.12.0: „Abnahmeprotokoll“ bzw. „Teilabnahme“ (in der Sprache des Protokolls). */
  dokTitel: string; weitereMitarbeiter: string[]; pflegeanleitung: boolean; grabnerordner: boolean | null;
  raeume: PublicRaum[]; maengel: PublicMangel[]; nachtraege: PublicNachtrag[]; schluss: PublicSignatur[]; hatPdf: boolean;
  objektFotoAnzahl: number; maengelFotoAnzahl: number;
  /** Seit 1.16.0: Nummern der Kulanz-Positionen für die Zeile in der Gesamtübersicht (leer = keine Zeile). */
  kulanzNummern: string[];
};

/** Alle Storage-Pfade, die für die Seite signiert werden müssen (Vorschau, Original, Unterschriften). */
export function sammlePfade(doc: ProtokollDoc): string[] {
  const set = new Set<string>();
  for (const f of [...doc.fotos, ...(doc.objektFotos ?? [])]) {
    const a = pfadVorschau(f);
    const b = pfadOriginal(f);
    if (a) set.add(a);
    if (b) set.add(b);
  }
  for (const n of nachtraegeFuerKunde(doc)) {
    for (const f of n.fotos) {
      const a = pfadVorschau(f);
      const b = pfadOriginal(f);
      if (a) set.add(a);
      if (b) set.add(b);
    }
  }
  for (const u of doc.unterschriften) if (u.bildPath) set.add(u.bildPath);
  return [...set];
}

export function baueModell(doc: ProtokollDoc, signed: Record<string, string>, hatPdf: boolean): PublicModell {
  const url = (p: string | null) => (p ? signed[p] ?? null : null);
  const raumName = (id: string | null) => doc.raeume.find((r) => r.id === id)?.name ?? "";
  const maengelSortiert = [...doc.maengel].sort((a, b) => a.sort - b.sort);
  const mangelNr = (m: Mangel) => `M${maengelSortiert.indexOf(m) + 1}`;
  const posTitel = (p: Position | undefined) => (p ? `${p.nr} ${p.titel}`.trim() : "");

  const sig = (u: Unterschrift | undefined, titel: string): PublicSignatur[] =>
    u ? [{ name: u.name, rolle: u.rolle, zeitpunkt: unterschriftDatum(doc, u), bild: url(u.bildPath), titel }] : [];

  const maengel: PublicMangel[] = maengelSortiert.map((m) => {
    const p = doc.positionen.find((x) => x.id === m.positionId);
    const nr = mangelNr(m);
    const k = p?.pruefpunkte.find((x) => x.id === m.pruefpunktId);
    return {
      nr, art: mangelArt(doc, m), raum: raumName(m.raumId ?? p?.raumId ?? null), position: posTitel(p),
      pruefpunkt: k ? (doc.sprache === "en" ? k.textEn || k.textDe : k.textDe) : "", text: m.text, frist: m.frist, erledigt: Boolean(m.erledigtAt),
      fotos: doc.fotos.filter((f) => f.mangelId === m.id).map((f, i) => ({
        id: f.id, vorschau: url(pfadVorschau(f)), original: url(pfadOriginal(f)), breite: f.breite, hoehe: f.hoehe,
        caption: `${nr}.${i + 1} · ${m.text}`,
      })),
    };
  });

  // Objektfotos: an der Position (pruefpunktId leer) oder seit 1.12.0 an einem Prüfpunkt – dann direkt unter diesem.
  const objektFotos = (p: Position, raum: Raum, pruefpunktId: string | null, zusatz: string): PublicFoto[] =>
    objektFotosVon(doc, p.id, pruefpunktId).map((f) => ({
      id: f.id, vorschau: url(pfadVorschau(f)), original: url(pfadOriginal(f)), breite: f.breite, hoehe: f.hoehe,
      caption: `${raum.name} · ${posTitel(p)}${zusatz ? ` · ${zusatz}` : ""}`,
    }));
  const posModell = (p: Position, raum: Raum): PublicPosition => ({
    nr: p.nr, titel: p.titel, menge: p.menge, einheit: p.einheit, langtext: p.langtext, bemerkung: p.bemerkung,
    status: positionStatus(p),
    kulanz: p.kulanz === true,
    pruefpunkte: p.pruefpunkte.map((k) => {
      const text = doc.sprache === "en" ? k.textEn || k.textDe : k.textDe;
      return { text, status: k.status, fotos: objektFotos(p, raum, k.id, text) };
    }),
    fotos: objektFotos(p, raum, null, ""),
  });

  const raeume: PublicRaum[] = doc.raeume
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .filter((r) => doc.positionen.some((p) => p.raumId === r.id))
    .map((r) => {
      const alle = doc.positionen.filter((p) => p.raumId === r.id).sort((a, b) => a.sort - b.sort);
      const rel = relevantePositionen(doc, r.id).sort((a, b) => a.sort - b.sort);
      const f = fortschritt(rel);
      return {
        id: r.id, name: r.name, etage: r.etage, material: r.materialText, bemerkung: r.bemerkung,
        zaehler: { gesamt: f.gesamt, io: f.io, mangel: f.mangel, fehlt: f.fehlt, nichtPruefbar: f.nichtPruefbar, offen: f.offen },
        positionen: rel.map((p) => posModell(p, r)),
        ausgeblendet: alle.filter((p) => !p.relevant).map((p) => posModell(p, r)),
      };
    })
    .filter((r) => r.positionen.length > 0 || r.ausgeblendet.length > 0);

  // Nachträge: ausschließlich über die Whitelist (keine Stunden, Mitarbeiter, Erledigt-Stände).
  const nachtraege: PublicNachtrag[] = nachtraegeFuerKunde(doc).map((n) => ({
    nr: n.nr, text: n.text, bezug: n.bezug,
    fotos: n.fotos.map((f, i) => ({
      id: f.id, vorschau: url(pfadVorschau(f)), original: url(pfadOriginal(f)), breite: f.breite, hoehe: f.hoehe,
      caption: `${n.nr ? `${n.nr}.${i + 1} · ` : ""}${n.text}`,
    })),
  }));

  return {
    sprache: doc.sprache, version: doc.version, kommission: doc.kommissionNr, kunde: doc.kunde, projekt: doc.projekt, titel: doc.titel, ort: doc.ort,
    datum: doc.abgeschlossenAt ?? doc.beginnAt, mitarbeiter: doc.mitarbeiterName,
    // Keine E-Mail-Adressen der Teilnehmer auf der öffentlichen Seite.
    teilnehmer: doc.teilnehmer.map((t) => ({ name: t.name, rolle: t.rolle ? (doc.sprache === "en" ? rolleEn(t.rolle) : t.rolle) : "" })), bemerkung: doc.bemerkung,
    dokTitel: protokollTitel(abnahmeArtVon(doc), doc.sprache),
    weitereMitarbeiter: (doc.weitereMitarbeiter ?? []).map((m) => m.name).filter(Boolean),
    pflegeanleitung: doc.pflegeanleitung === true,
    grabnerordner: zeigeGrabnerordner(doc) ? doc.grabnerordner === true : null,
    raeume, maengel, nachtraege,
    schluss: [...sig(findeUnterschrift(doc, "schluss_kunde", null), "kunde"), ...sig(findeUnterschrift(doc, "schluss_mitarbeiter", null), "mitarbeiter")],
    hatPdf,
    objektFotoAnzahl: raeume.reduce(
      (n, r) => n + r.positionen.reduce((m, p) => m + p.fotos.length + p.pruefpunkte.reduce((a, k) => a + k.fotos.length, 0), 0),
      0,
    ),
    maengelFotoAnzahl: maengel.reduce((n, m) => n + m.fotos.length, 0),
    kulanzNummern: kulanzNummern(doc),
  };
}

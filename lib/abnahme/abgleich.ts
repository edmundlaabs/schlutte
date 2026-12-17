import { positionStatus } from "./logic.ts";
import type { Foto, Kundenwunsch, Mangel, ObjektFoto, Position, ProtokollDoc, PruefStatus, Pruefpunkt, Raum, Unterschrift } from "./types.ts";
import { ntLabel, wunschFotosVon } from "./kundenwunsch.ts";

/**
 * Abgleich zweier Stände desselben Protokolls (Tablet = „lokal“, Datenbank = „server“), wenn beide seit dem letzten
 * gemeinsamen Stand („basis“) verändert wurden. Es gibt kein Auschecken mehr: mehrere Geräte dürfen parallel arbeiten.
 *
 * Ablauf: `berechneAenderungen` listet jeden Unterschied (Kopf, Räume, Positionen, Prüfpunkte, Mängel, Fotos,
 * Unterschriften) und sagt, wer ihn gemacht hat. Der Nutzer wählt je Eintrag „Tablet“ oder „Server“ – daraus wird
 * hinzugefügt (zusammenfügen), ersetzt oder gelöscht. `fuehreZusammen` baut daraus das neue Protokoll.
 * Fehlt die Basis (älteres Tablet-Dokument), gelten alle Unterschiede als Konflikt.
 */

export type Seite = "lokal" | "server";
export type Gruppe = "Kopf" | "Raum" | "Position" | "Prüfpunkt" | "Mangel" | "Foto" | "Objektfoto" | "Nachtrag" | "Unterschrift" | "Arbeitszeile";

export type Aenderung = {
  /** Stabiler Schlüssel (z. B. „pos:<id>“, „kopf:ort“). */
  key: string;
  gruppe: Gruppe;
  /** Lesbare Bezeichnung des betroffenen Eintrags. */
  titel: string;
  /** Wer hat gegenüber der Basis geändert? „beide“ = Konflikt. */
  von: Seite | "beide";
  /** Anzeige des Werts auf der jeweiligen Seite; null = nicht vorhanden. */
  lokal: string | null;
  server: string | null;
  /** 1.17.0: Es gab keinen gemeinsamen Stand (ältere Kopie) – „beide“ heißt dann nur „unbekannt“. */
  ohneBasis?: true;
};

export type Wahlen = Record<string, Seite>;

/**
 * Vorauswahl: die Änderung der Seite, die geändert hat; bei Konflikt der Tablet-Stand.
 * 1.17.0: Der durchführende Mitarbeiter wird im Büro zugewiesen. Ohne gemeinsamen Stand lässt sich nicht erkennen, ob er
 * auf dem Gerät bewusst geändert wurde – dann gilt die Zuweisung vom Server (eine alte Kopie setzt sie nicht still zurück).
 * Mit Basis und Änderung auf beiden Seiten bleibt es beim Gerät (dort wurde er bewusst geändert).
 */
export function standardWahl(a: Aenderung): Seite {
  if (a.key === "kopf:mitarbeiter" && a.ohneBasis) return "server";
  return a.von === "server" ? "server" : "lokal";
}

/** Was passiert, wenn für diesen Eintrag die Seite gewählt wird? */
export function aktion(a: Aenderung, wahl: Seite): "hinzufuegen" | "ersetzen" | "loeschen" {
  const gewaehlt = wahl === "lokal" ? a.lokal : a.server;
  const andere = wahl === "lokal" ? a.server : a.lokal;
  if (gewaehlt === null) return "loeschen";
  return andere === null ? "hinzufuegen" : "ersetzen";
}

// ─── Eintragskatalog je Stand ────────────────────────────────────────────────

type Eintrag = { gruppe: Gruppe; titel: string; norm: string; anzeige: string };

const STATUS: Record<PruefStatus, string> = { offen: "offen", io: "i. O.", mangel: "Mangel", fehlt: "fehlt", nicht_pruefbar: "nicht prüfbar" };
const j = (x: unknown) => JSON.stringify(x);

const KOPF: { id: string; titel: string; wert: (d: ProtokollDoc) => unknown; anzeige: (d: ProtokollDoc) => string }[] = [
  { id: "kunde", titel: "Kunde", wert: (d) => d.kunde.trim(), anzeige: (d) => d.kunde || "—" },
  { id: "projekt", titel: "Projekt", wert: (d) => d.projekt.trim(), anzeige: (d) => d.projekt || "—" },
  { id: "titel", titel: "Bezeichnung", wert: (d) => d.titel.trim(), anzeige: (d) => d.titel || "—" },
  { id: "ort", titel: "Ort", wert: (d) => d.ort.trim(), anzeige: (d) => d.ort || "—" },
  { id: "sprache", titel: "Sprache", wert: (d) => d.sprache, anzeige: (d) => (d.sprache === "en" ? "English" : "Deutsch") },
  { id: "kundeEmail", titel: "Kunden-E-Mail", wert: (d) => d.kundeEmail.trim(), anzeige: (d) => d.kundeEmail || "—" },
  { id: "kopieEmail", titel: "Kopie-E-Mail", wert: (d) => d.kopieEmail.trim(), anzeige: (d) => d.kopieEmail || "—" },
  { id: "bemerkung", titel: "Bemerkung", wert: (d) => d.bemerkung.trim(), anzeige: (d) => d.bemerkung || "—" },
  { id: "beginnAt", titel: "Beginn", wert: (d) => d.beginnAt, anzeige: (d) => d.beginnAt ?? "—" },
  { id: "mitarbeiter", titel: "Durchführender Mitarbeiter", wert: (d) => [d.mitarbeiterId, d.mitarbeiterName.trim()], anzeige: (d) => d.mitarbeiterName || "—" },
  { id: "kommission", titel: "Kommission", wert: (d) => [d.commissionId, d.kommissionNr.trim()], anzeige: (d) => d.kommissionNr || "ohne Kommission" },
  {
    id: "teilnehmer", titel: "Teilnehmer",
    wert: (d) => d.teilnehmer.map((t) => [t.name, t.rolle ?? "", (t.email ?? "").trim().toLowerCase()]).sort(),
    anzeige: (d) => d.teilnehmer.map((t) => `${t.name}${t.email ? ` <${t.email}>` : ""}`).join(", ") || "—",
  },
  // Abschluss-Angaben (seit 1.12.0 im Abgleich; vorher galt hier stillschweigend der Server-Stand).
  { id: "abnehmer", titel: "Kunde / Abnehmer", wert: (d) => (d.abnehmerName ?? "").trim(), anzeige: (d) => d.abnehmerName || "—" },
  { id: "pflegeanleitung", titel: "Pflegeanleitung übergeben", wert: (d) => d.pflegeanleitung === true, anzeige: (d) => (d.pflegeanleitung ? "ja" : "nein") },
  { id: "grabnerordner", titel: "Grabnerordner übergeben", wert: (d) => d.grabnerordner === true, anzeige: (d) => (d.grabnerordner ? "ja" : "nein") },
  {
    id: "weitereMitarbeiter", titel: "Weitere Mitarbeiter",
    wert: (d) => (d.weitereMitarbeiter ?? []).map((m) => [m.employeeId, m.name]).sort(),
    anzeige: (d) => (d.weitereMitarbeiter ?? []).map((m) => m.name).join(", ") || "—",
  },
  { id: "abnahmeArt", titel: "Abnahme / Teilabnahme", wert: (d) => d.abnahmeArt ?? null, anzeige: (d) => (d.abnahmeArt === "teilabnahme" ? "Teilabnahme" : d.abnahmeArt === "abnahme" ? "Abnahme" : "automatisch") },
  { id: "kopieInfo", titel: "Kopie an info@grabner.design", wert: (d) => d.kopieInfo === true, anzeige: (d) => (d.kopieInfo ? "ja" : "nein") },
];

function raumEintrag(r: Raum): Eintrag {
  return {
    gruppe: "Raum", titel: `Raum „${r.name}“`,
    norm: j([r.name, r.etage, r.materialText, r.bemerkung]),
    anzeige: [r.etage, r.name].filter(Boolean).join(" · "),
  };
}

function posEintrag(p: Position, raeume: Raum[]): Eintrag {
  const raum = raeume.find((r) => r.id === p.raumId)?.name ?? "ohne Raum";
  // Der Status einer Position mit Prüfpunkten ergibt sich aus diesen und ist dort aufgelistet.
  const status = p.pruefpunkte.length === 0 ? p.status : null;
  return {
    gruppe: "Position", titel: `Position ${p.nr} ${p.titel}`.trim(),
    // Kulanz: fehlt (älteres Gerät) = nein, damit kein Scheinunterschied entsteht.
    norm: j([p.nr, p.titel, p.menge, p.einheit, p.artikel, p.langtext, p.relevant, p.vorlageId, p.raumId, p.bemerkung, status, p.kulanz === true]),
    anzeige: [raum, p.menge && `${p.menge} ${p.einheit}`.trim(), status ? STATUS[status] : null, p.relevant ? null : "ausgeblendet", p.kulanz ? "Kulanz" : null, p.bemerkung].filter(Boolean).join(" · "),
  };
}

function ppEintrag(k: Pruefpunkt, p: Position): Eintrag {
  return {
    gruppe: "Prüfpunkt", titel: `Prüfpunkt „${k.textDe}“ (Position ${p.nr})`,
    norm: j([k.textDe, k.textEn, k.status, k.bemerkung]),
    anzeige: [STATUS[k.status], k.bemerkung].filter(Boolean).join(" · "),
  };
}

function mangelEintrag(m: Mangel, d: ProtokollDoc): Eintrag {
  const pos = d.positionen.find((p) => p.id === m.positionId);
  return {
    gruppe: "Mangel", titel: `Mangel${pos ? ` an Position ${pos.nr}` : ""}: ${m.text.slice(0, 60)}`,
    norm: j([m.text, m.frist, m.erledigtAt, m.raumId, m.positionId, m.pruefpunktId]),
    anzeige: [m.text, m.frist && `Frist ${m.frist}`, m.erledigtAt ? "erledigt" : null].filter(Boolean).join(" · "),
  };
}

function fotoEintrag(f: Foto, d: ProtokollDoc): Eintrag {
  const m = d.maengel.find((x) => x.id === f.mangelId);
  return { gruppe: "Foto", titel: `Foto zu Mangel „${(m?.text ?? "").slice(0, 40)}“`, norm: j([f.mangelId]), anzeige: "vorhanden" };
}

function objektFotoEintrag(f: { positionId: string; pruefpunktId?: string | null }, d: ProtokollDoc): Eintrag {
  const p = d.positionen.find((x) => x.id === f.positionId);
  const k = p?.pruefpunkte.find((x) => x.id === f.pruefpunktId);
  return {
    gruppe: "Objektfoto",
    titel: `Foto vom Objekt${p ? ` (Position ${p.nr} ${p.titel}${k ? `, Prüfpunkt „${k.textDe}“` : ""})` : ""}`,
    // ?? null: ältere Geräte kennen das Feld nicht (undefined), der Server liefert null – das ist derselbe Stand.
    norm: j([f.positionId, f.pruefpunktId ?? null]),
    anzeige: "vorhanden",
  };
}

/** 1.13.0: Nachträge (Kundenwünsche) im Abgleich. Die NT-Nummer zählt nicht als Änderung (sie vergibt der Server). */
function wunschEintrag(w: Kundenwunsch): Eintrag {
  const fotos = wunschFotosVon(w).map((f) => f.id).sort();
  return {
    gruppe: "Nachtrag", titel: `Nachtrag ${ntLabel(w) || ""}: ${w.text.slice(0, 50)}`.replace("  ", " "),
    norm: j([w.text, w.raumId, w.position, fotos]),
    anzeige: [w.text, w.position, fotos.length ? `${fotos.length} Foto${fotos.length > 1 ? "s" : ""}` : null].filter(Boolean).join(" · "),
  };
}

function sigEintrag(u: Unterschrift): Eintrag {
  return {
    gruppe: "Unterschrift", titel: `Unterschrift ${u.name} (${u.bezug.replace("_", " ")})`,
    norm: j([u.bezug, u.bezugId, u.name, u.rolle, u.zeitpunkt]),
    anzeige: `${u.name}${u.rolle ? `, ${u.rolle}` : ""}`,
  };
}

function katalog(d: ProtokollDoc): Map<string, Eintrag> {
  const m = new Map<string, Eintrag>();
  for (const k of KOPF) {
    m.set(`kopf:${k.id}`, { gruppe: "Kopf", titel: k.titel, norm: j(k.wert(d)), anzeige: k.anzeige(d) });
  }
  for (const r of d.raeume) m.set(`raum:${r.id}`, raumEintrag(r));
  for (const p of d.positionen) {
    m.set(`pos:${p.id}`, posEintrag(p, d.raeume));
    for (const k of p.pruefpunkte) m.set(`pp:${p.id}:${k.id}`, ppEintrag(k, p));
  }
  for (const x of d.maengel) m.set(`mangel:${x.id}`, mangelEintrag(x, d));
  for (const f of d.fotos) m.set(`foto:${f.id}`, fotoEintrag(f, d));
  for (const f of d.objektFotos ?? []) m.set(`objfoto:${f.id}`, objektFotoEintrag(f, d));
  for (const w of d.kundenwuensche ?? []) m.set(`wunsch:${w.id}`, wunschEintrag(w));
  for (const u of d.unterschriften) m.set(`sig:${u.id}`, sigEintrag(u));
  return m;
}

/**
 * Alle Unterschiede zwischen Tablet- und Server-Stand. Prüfpunkte einer Position, die nur auf einer Seite existiert,
 * werden nicht einzeln aufgelistet (sie gehören zur Position).
 */
export function berechneAenderungen(basis: ProtokollDoc | null | undefined, lokal: ProtokollDoc, server: ProtokollDoc): Aenderung[] {
  const L = katalog(lokal);
  const S = katalog(server);
  const B = basis ? katalog(basis) : null;
  const lokalPos = new Set(lokal.positionen.map((p) => p.id));
  const serverPos = new Set(server.positionen.map((p) => p.id));

  const keys = new Set([...L.keys(), ...S.keys()]);
  const out: Aenderung[] = [];
  for (const key of keys) {
    const l = L.get(key);
    const s = S.get(key);
    if (l && s && l.norm === s.norm) continue;
    if (key.startsWith("pp:")) {
      const posId = key.split(":")[1];
      if (!(lokalPos.has(posId) && serverPos.has(posId))) continue;
    }
    const b = B?.get(key);
    const lokalGeaendert = !B ? true : (l?.norm ?? null) !== (b?.norm ?? null);
    const serverGeaendert = !B ? true : (s?.norm ?? null) !== (b?.norm ?? null);
    const von: Aenderung["von"] = lokalGeaendert && serverGeaendert ? "beide" : lokalGeaendert ? "lokal" : "server";
    const ref = l ?? s!;
    out.push({ key, gruppe: ref.gruppe, titel: ref.titel, von, lokal: l ? l.anzeige : null, server: s ? s.anzeige : null, ...(B ? {} : { ohneBasis: true as const }) });
  }
  const reihenfolge: Record<Gruppe, number> = { Kopf: 0, Raum: 1, Position: 2, "Prüfpunkt": 3, Mangel: 4, Foto: 5, Objektfoto: 5, Nachtrag: 6, Unterschrift: 7, Arbeitszeile: 8 };
  return out.sort((a, b) => reihenfolge[a.gruppe] - reihenfolge[b.gruppe]);
}

// ─── Zusammenführen ──────────────────────────────────────────────────────────

const nummeriert = <T extends { sort: number }>(liste: T[]): T[] =>
  [...liste].sort((a, b) => a.sort - b.sort).map((x, i) => ({ ...x, sort: i }));

/**
 * Baut aus beiden Ständen das neue Protokoll. Ausgangspunkt ist der Server-Stand; für jeden aufgelisteten Eintrag
 * entscheidet `wahlen` (fehlt ein Schlüssel: die Vorauswahl). Eintrag auf der gewählten Seite nicht vorhanden = gelöscht.
 * Bezüge (Mängel zu Positionen, Fotos zu Mängeln, Unterschriften zu Räumen/Positionen) werden bereinigt.
 */
export function fuehreZusammen(basis: ProtokollDoc | null | undefined, lokal: ProtokollDoc, server: ProtokollDoc, wahlen: Wahlen): ProtokollDoc {
  const liste = berechneAenderungen(basis, lokal, server);
  const wahl = (key: string): Seite => wahlen[key] ?? (() => {
    const a = liste.find((x) => x.key === key);
    return a ? standardWahl(a) : "server";
  })();
  const betroffen = new Set(liste.map((a) => a.key));
  const quelle = (key: string): ProtokollDoc => (betroffen.has(key) ? (wahl(key) === "lokal" ? lokal : server) : server);

  // Kopf
  let doc: ProtokollDoc = { ...server };
  const kopfVon = (id: string): ProtokollDoc => quelle(`kopf:${id}`);
  doc = {
    ...doc,
    kunde: kopfVon("kunde").kunde, projekt: kopfVon("projekt").projekt, titel: kopfVon("titel").titel, ort: kopfVon("ort").ort,
    sprache: kopfVon("sprache").sprache, kundeEmail: kopfVon("kundeEmail").kundeEmail, kopieEmail: kopfVon("kopieEmail").kopieEmail,
    bemerkung: kopfVon("bemerkung").bemerkung, beginnAt: kopfVon("beginnAt").beginnAt,
    mitarbeiterId: kopfVon("mitarbeiter").mitarbeiterId, mitarbeiterName: kopfVon("mitarbeiter").mitarbeiterName,
    commissionId: kopfVon("kommission").commissionId, kommissionNr: kopfVon("kommission").kommissionNr,
    teilnehmer: kopfVon("teilnehmer").teilnehmer,
    abnehmerName: kopfVon("abnehmer").abnehmerName, pflegeanleitung: kopfVon("pflegeanleitung").pflegeanleitung,
    grabnerordner: kopfVon("grabnerordner").grabnerordner, weitereMitarbeiter: kopfVon("weitereMitarbeiter").weitereMitarbeiter,
    abnahmeArt: kopfVon("abnahmeArt").abnahmeArt, kopieInfo: kopfVon("kopieInfo").kopieInfo,
    // Abschlussdaten und das lokal erzeugte PDF gehören zum Tablet-Stand.
    status: lokal.status, abgeschlossenAt: lokal.abgeschlossenAt, pdfPath: lokal.pdfPath ?? server.pdfPath,
    // Angepasstes Abnahme-Datum liegt nur auf dem Gerät (wird beim Abschluss zu abgeschlossenAt).
    abnahmeAm: lokal.abnahmeAm,
  };

  // Räume
  const raumIds = new Set([...lokal.raeume.map((r) => r.id), ...server.raeume.map((r) => r.id)]);
  const raeume: Raum[] = [];
  for (const id of raumIds) {
    const r = quelle(`raum:${id}`).raeume.find((x) => x.id === id);
    if (r) raeume.push(r);
  }

  // Positionen samt Prüfpunkten
  const posIds = new Set([...lokal.positionen.map((p) => p.id), ...server.positionen.map((p) => p.id)]);
  const positionen: Position[] = [];
  for (const id of posIds) {
    const q = quelle(`pos:${id}`);
    const p = q.positionen.find((x) => x.id === id);
    if (!p) continue;
    const inBeiden = lokal.positionen.some((x) => x.id === id) && server.positionen.some((x) => x.id === id);
    let pruefpunkte: Pruefpunkt[] = p.pruefpunkte;
    if (inBeiden) {
      const lp = lokal.positionen.find((x) => x.id === id)!.pruefpunkte;
      const sp = server.positionen.find((x) => x.id === id)!.pruefpunkte;
      const ppIds = new Set([...lp.map((k) => k.id), ...sp.map((k) => k.id)]);
      pruefpunkte = [];
      for (const kid of ppIds) {
        const k = quelle(`pp:${id}:${kid}`).positionen.find((x) => x.id === id)?.pruefpunkte.find((x) => x.id === kid);
        if (k) pruefpunkte.push(k);
      }
      pruefpunkte = nummeriert(pruefpunkte);
    }
    const mitPP = { ...p, pruefpunkte };
    positionen.push(pruefpunkte.length > 0 ? { ...mitPP, status: positionStatus(mitPP) } : mitPP);
  }
  const posVorhanden = new Set(positionen.map((p) => p.id));
  const raumVorhanden = new Set(raeume.map((r) => r.id));
  const ppVorhanden = new Set(positionen.flatMap((p) => p.pruefpunkte.map((k) => k.id)));
  // Foto an einem Prüfpunkt, der im zusammengeführten Stand fehlt: bleibt an der Position (wie beim Löschen des Punkts).
  const prueffotoBezug = (f: ObjektFoto): Partial<ObjektFoto> =>
    f.pruefpunktId && !ppVorhanden.has(f.pruefpunktId) ? { pruefpunktId: null } : {};

  // Mängel, Fotos, Unterschriften
  const maengelIds = new Set([...lokal.maengel.map((m) => m.id), ...server.maengel.map((m) => m.id)]);
  const maengel: Mangel[] = [];
  for (const id of maengelIds) {
    const m = quelle(`mangel:${id}`).maengel.find((x) => x.id === id);
    if (!m) continue;
    if (m.positionId && !posVorhanden.has(m.positionId)) continue; // Position gelöscht → Mangel entfällt
    maengel.push({
      ...m,
      raumId: m.raumId && raumVorhanden.has(m.raumId) ? m.raumId : null,
      pruefpunktId: m.pruefpunktId && ppVorhanden.has(m.pruefpunktId) ? m.pruefpunktId : null,
    });
  }
  const mangelVorhanden = new Set(maengel.map((m) => m.id));
  const fotoIds = new Set([...lokal.fotos.map((f) => f.id), ...server.fotos.map((f) => f.id)]);
  const fotos: Foto[] = [];
  for (const id of fotoIds) {
    const q = quelle(`foto:${id}`);
    // Pfad bevorzugt vom Stand, der das Bild schon hochgeladen hat.
    const f = q.fotos.find((x) => x.id === id);
    const alt = (q === lokal ? server : lokal).fotos.find((x) => x.id === id);
    if (f && mangelVorhanden.has(f.mangelId)) fotos.push({ ...f, path: f.path ?? alt?.path ?? null });
  }
  const objIds = new Set([...(lokal.objektFotos ?? []).map((f) => f.id), ...(server.objektFotos ?? []).map((f) => f.id)]);
  const objektFotos: ObjektFoto[] = [];
  for (const id of objIds) {
    const q = quelle(`objfoto:${id}`);
    const f = (q.objektFotos ?? []).find((x) => x.id === id);
    const alt = ((q === lokal ? server : lokal).objektFotos ?? []).find((x) => x.id === id);
    if (f && posVorhanden.has(f.positionId)) objektFotos.push({ ...f, path: f.path ?? alt?.path ?? null, ...prueffotoBezug(f) });
  }
  const sigIds = new Set([...lokal.unterschriften.map((u) => u.id), ...server.unterschriften.map((u) => u.id)]);
  const unterschriften: Unterschrift[] = [];
  for (const id of sigIds) {
    const q = quelle(`sig:${id}`);
    const u = q.unterschriften.find((x) => x.id === id);
    const alt = (q === lokal ? server : lokal).unterschriften.find((x) => x.id === id);
    if (!u) continue;
    if (u.bezug === "raum" && u.bezugId && !raumVorhanden.has(u.bezugId)) continue;
    if (u.bezug === "position" && u.bezugId && !posVorhanden.has(u.bezugId)) continue;
    unterschriften.push({ ...u, bildPath: u.bildPath ?? alt?.bildPath ?? null });
  }

  // Nachträge (1.13.0): je Eintrag gewählter Stand; die Nummer kommt bevorzugt vom Server (endgültig), Fotopfade vom Stand,
  // der sie schon kennt. Ein Gerätestand ohne Kundenwünsche (vor 1.9.0) lässt die Liste des Servers stehen.
  const raumOk = (id: string | null) => (id && raumVorhanden.has(id) ? id : null);
  let kundenwuensche = server.kundenwuensche;
  if (lokal.kundenwuensche !== undefined || server.kundenwuensche !== undefined) {
    const lw = lokal.kundenwuensche ?? [];
    const sw = server.kundenwuensche ?? [];
    const ids = [...new Set([...sw.map((w) => w.id), ...lw.map((w) => w.id)])];
    const liste: Kundenwunsch[] = [];
    for (const id of ids) {
      const q = quelle(`wunsch:${id}`);
      const w = (q.kundenwuensche ?? []).find((x) => x.id === id);
      if (!w) continue;
      const sv = sw.find((x) => x.id === id);
      const lv = lw.find((x) => x.id === id);
      const pfad = <F extends { id: string; path: string | null }>(f: F): F => {
        const alle = [...(sv ? wunschFotosVon(sv) : []), ...(lv ? wunschFotosVon(lv) : [])];
        return { ...f, path: f.path ?? alle.find((x) => x.id === f.id && x.path)?.path ?? null };
      };
      const nr = sv?.nr && !sv.nrVorlaeufig ? { nr: sv.nr, nrVorlaeufig: false } : { nr: w.nr, nrVorlaeufig: w.nrVorlaeufig };
      liste.push({ ...w, ...nr, raumId: raumOk(w.raumId), foto: w.foto ? pfad(w.foto) : null, ...(w.fotos ? { fotos: w.fotos.map(pfad) } : {}) });
    }
    kundenwuensche = nummeriert(liste);
  }

  return {
    ...doc,
    rev: server.rev,
    ...(kundenwuensche !== undefined ? { kundenwuensche } : {}),
    ntHoechste: Math.max(lokal.ntHoechste ?? 0, server.ntHoechste ?? 0) || undefined,
    raeume: nummeriert(raeume),
    positionen: nummeriert(positionen.map((p) => ({ ...p, raumId: p.raumId && raumVorhanden.has(p.raumId) ? p.raumId : null }))),
    maengel: nummeriert(maengel),
    fotos,
    objektFotos,
    unterschriften,
  };
}

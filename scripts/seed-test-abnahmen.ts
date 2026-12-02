/**
 * Legt Testdaten für die Abnahme an: drei Testkunden („TEST – …“) in unterschiedlichen Zuständen und einen Regiebericht.
 *
 *   node --env-file=.env.local scripts/seed-test-abnahmen.ts --mitarbeiter "Vorname Nachname"
 *
 * Die Dokumente werden mit den Fachfunktionen der App gebaut (edit.ts, logic.ts, kundenwunsch.ts, behebung.ts,
 * regie-logic.ts), über `docToRows` in Tabellenzeilen übersetzt und in derselben Reihenfolge geschrieben wie
 * „Protokoll anlegen“ (legeProtokollAn) und der Sync vom Tablet (/api/abnahme/sync). Das PDF erzeugt derselbe
 * Generator wie auf dem iPad. Es wird kein Versand vorgemerkt (keine Mails); Kunden-Adressen sind @example.com.
 * Gibt es schon „TEST – …“-Daten, bricht das Skript ab: vorher scripts/delete-test-abnahmen.ts ausführen.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { leeresProtokoll, neuePosition, neuerRaum, type PositionEingabe } from "../lib/abnahme/edit.ts";
import { kannAbschliessen, raumAlleIo, setzeMangel, setzeStatus, setzeUnterschrift, type ItemRef } from "../lib/abnahme/logic.ts";
import { fuegeWunschHinzu } from "../lib/abnahme/kundenwunsch.ts";
import { docToRows } from "../lib/abnahme/mapping.ts";
import { pfadFuer, thumbPfadVon } from "../lib/abnahme/pfade.ts";
import { erzeugeProtokollPdf, type PdfBild } from "../lib/abnahme/pdf/protokoll.ts";
import { erzeugeQrPng } from "../lib/abnahme/pdf/qr.ts";
import { erzeugePublicToken, publicUrl } from "../lib/abnahme/public-token.ts";
import { baueBehebungsPunkte, punktZuRow } from "../lib/abnahme/behebung.ts";
import { neueZeile, neuesRegieDoc, regieToRows } from "../lib/abnahme/regie-logic.ts";
import type { Foto, KundenwunschFoto, Position, ProtokollDoc, RegieDoc, Verantwortlich } from "../lib/abnahme/types.ts";
import { BUCKET, TEST_LIKE, TEST_PRAEFIX, adminClient, argument } from "./test-abnahmen/gemeinsam.ts";

const DATEIEN = fileURLToPath(new URL("./test-abnahmen/", import.meta.url));
const FONTS = fileURLToPath(new URL("../public/fonts/", import.meta.url));
const datei = (name: string) => new Uint8Array(readFileSync(DATEIEN + name));

const STUNDE = 3600_000;
const TAG = 24 * STUNDE;
const iso = (ms: number) => new Date(ms).toISOString();
const datum = (ms: number) => iso(ms).slice(0, 10);
const jetzt = Date.now();

type Mitarbeiter = { id: string; name: string };
type Upload = { pfad: string; bytes: Uint8Array; mime: string };
type Ergebnis = { kunde: string; typ: string; id: string; status: string; details: string };

// ─── Dokument bauen (Hilfen um die App-Funktionen) ───────────────────────────

class Bau {
  doc: ProtokollDoc;
  uploads: Upload[] = [];
  bilder = new Map<string, PdfBild>();
  private fotoNr = 0;

  constructor(kopf: Partial<ProtokollDoc>, ma: Mitarbeiter) {
    this.doc = {
      ...leeresProtokoll({ id: crypto.randomUUID(), mitarbeiterId: ma.id, mitarbeiterName: ma.name }),
      kundenwuensche: [], objektFotos: [], abnehmerName: "", pflegeanleitung: false, folgeVon: null, pdfMailPath: null,
      publicToken: null, publicAktiv: true, publicErstelltAt: null, publicWiderrufenAt: null,
      ...kopf,
    };
  }

  raum(name: string, etage: string, materialText = ""): string {
    const r = neuerRaum(this.doc, name, { etage, materialText });
    this.doc = r.doc;
    return r.raum.id;
  }

  position(raumId: string, e: PositionEingabe): Position {
    const r = neuePosition(this.doc, raumId, e);
    this.doc = r.doc;
    return r.position;
  }

  /** Prüfpunkt einer Position über seinen deutschen Text (null = Position ohne Prüfpunkte). */
  ref(p: Position, pruefpunkt: string | null = null): ItemRef {
    if (pruefpunkt === null) return { positionId: p.id, pruefpunktId: null };
    const k = p.pruefpunkte.find((x) => x.textDe === pruefpunkt);
    if (!k) throw new Error(`Prüfpunkt „${pruefpunkt}“ fehlt an ${p.titel}`);
    return { positionId: p.id, pruefpunktId: k.id };
  }

  io(ref: ItemRef) {
    this.doc = setzeStatus(this.doc, ref, "io").doc;
  }

  alleIo(raumId: string) {
    this.doc = raumAlleIo(this.doc, raumId);
  }

  mangel(ref: ItemRef, text: string, opt: { frist?: string; art?: "mangel" | "fehlt"; verantwortlich?: Verantwortlich; firma?: string; fotos?: number[] } = {}) {
    this.doc = setzeMangel(this.doc, ref, { text, frist: opt.frist ?? "", verantwortlich: opt.verantwortlich ?? "intern", verantwortlichFirma: opt.firma }, opt.art ?? "mangel");
    const m = this.doc.maengel.find((x) => x.positionId === ref.positionId && x.pruefpunktId === ref.pruefpunktId)!;
    for (const n of opt.fotos ?? []) this.doc = { ...this.doc, fotos: [...this.doc.fotos, { ...this.foto(n), mangelId: m.id }] };
  }

  /** Foto wie von der Kamera: 1600 px (PDF/Begehung), Vorschau 600 px, Original (hier dieselbe Datei). */
  foto(n: number): Omit<Foto, "mangelId"> & KundenwunschFoto {
    const id = crypto.randomUUID();
    const d = this.doc.id;
    const bytes = datei(`testfoto-${n}.jpg`);
    const pfad = pfadFuer(d, "foto", id, "abnahme");
    const thumb = thumbPfadVon(d, id);
    const original = `protokoll/${d}/fotos/${id}.orig.jpg`;
    this.uploads.push({ pfad, bytes, mime: "image/jpeg" }, { pfad: thumb, bytes: datei(`testfoto-${n}.thumb.jpg`), mime: "image/jpeg" }, { pfad: original, bytes, mime: "image/jpeg" });
    this.bilder.set(id, { bytes, mime: "image/jpeg" });
    this.fotoNr++;
    return { id, path: pfad, pathThumb: thumb, pathOriginal: original, breite: 1600, hoehe: 1200, aufgenommenAt: iso(jetzt - 30 * 60_000 + this.fotoNr * 60_000) };
  }

  wunsch(text: string, raumId: string | null, position: string, fotoNr?: number) {
    const f = fotoNr ? this.foto(fotoNr) : null;
    const foto: KundenwunschFoto | null = f ? { id: f.id, path: f.path, pathThumb: f.pathThumb, breite: f.breite, hoehe: f.hoehe, aufgenommenAt: f.aufgenommenAt } : null;
    if (f) this.uploads = this.uploads.filter((u) => !u.pfad.endsWith(`${f.id}.orig.jpg`)); // Kundenwunsch-Fotos haben kein Original
    this.doc = fuegeWunschHinzu(this.doc, { text, raumId, position, foto });
  }

  unterschrift(bezug: "schluss_kunde" | "schluss_mitarbeiter", name: string, rolle: string, zeitpunkt: string) {
    const id = crypto.randomUUID();
    this.doc = setzeUnterschrift(this.doc, { id, bezug, bezugId: null, name, rolle, zeitpunkt }).doc;
    const bytes = datei(bezug === "schluss_kunde" ? "unterschrift-kunde.png" : "unterschrift-mitarbeiter.png");
    const pfad = pfadFuer(this.doc.id, "unterschrift", id, "abnahme");
    this.doc = { ...this.doc, unterschriften: this.doc.unterschriften.map((u) => (u.id === id ? { ...u, bildPath: pfad } : u)) };
    this.uploads.push({ pfad, bytes, mime: "image/png" });
    this.bilder.set(id, { bytes, mime: "image/png" });
  }

  /** Abschluss wie `schliesseProtokollAb`: Token, Zeitstempel, PDF (intern + Mail-Fassung) lokal erzeugen. */
  async abschliessen(abgeschlossenAt: string) {
    const pruefung = kannAbschliessen(this.doc);
    if (!pruefung.ok) throw new Error(`${this.doc.kunde}: Abschluss nicht möglich (${pruefung.gruende.join(", ")})`);
    const token = erzeugePublicToken();
    this.doc = {
      ...this.doc, status: "abgeschlossen", abgeschlossenAt, publicToken: token, publicAktiv: true, publicErstelltAt: abgeschlossenAt,
      pdfPath: pfadFuer(this.doc.id, "pdf", `pdf:${this.doc.id}`, "abnahme"),
      pdfMailPath: pfadFuer(this.doc.id, "pdf", `pdfmail:${this.doc.id}`, "abnahme"),
    };
    const pdf = await erzeugeProtokollPdf(this.doc, {
      fonts: async (n) => new Uint8Array(readFileSync(FONTS + n)),
      bilder: this.bilder,
      qrPng: await erzeugeQrPng(publicUrl(token)),
    });
    // Die Mail-Fassung verkleinert auf dem Gerät nur die Fotos; die Testfotos sind schon klein, daher dieselben Bytes.
    this.uploads.push({ pfad: this.doc.pdfPath!, bytes: pdf, mime: "application/pdf" }, { pfad: this.doc.pdfMailPath!, bytes: pdf, mime: "application/pdf" });
  }
}

// ─── Schreiben wie die App ───────────────────────────────────────────────────

async function pruefe<T>(was: string, p: PromiseLike<{ error: { message: string } | null; data?: T }>): Promise<T | undefined> {
  const r = await p;
  if (r.error) throw new Error(`${was}: ${r.error.message}`);
  return r.data;
}

/** 1) „Protokoll anlegen“ (manuell: nur Kopf, Status „bereit“), 2) Begehung auf dem Tablet und Sync (Dateien, dann Daten). */
async function speichereProtokoll(sb: SupabaseClient, bau: Bau, ma: Mitarbeiter): Promise<void> {
  const doc = bau.doc;
  const kopf = docToRows({
    ...doc, status: "bereit", rev: 0, beginnAt: null, abgeschlossenAt: null, pdfPath: null, pdfMailPath: null, publicToken: null, publicErstelltAt: null,
    raeume: [], positionen: [], maengel: [], fotos: [], objektFotos: [], unterschriften: [], kundenwuensche: [],
  }).protokoll;
  await pruefe("Protokoll anlegen", sb.from("abnahme_protokolle").insert({ ...kopf, created_by: ma.id }));

  for (const u of bau.uploads) {
    await pruefe(`Upload ${u.pfad}`, sb.storage.from(BUCKET).upload(u.pfad, u.bytes, { contentType: u.mime, upsert: true }));
  }

  const abschluss = doc.status === "abgeschlossen";
  const rows = docToRows(doc);
  delete (rows.protokoll as Record<string, unknown>).quelle;
  delete (rows.protokoll as Record<string, unknown>).folge_von;
  await pruefe("Protokoll (Sync)", sb.from("abnahme_protokolle").upsert({ ...rows.protokoll, status: abschluss ? "in_arbeit" : doc.status, abgeschlossen_at: null, rev: 1 }));
  const tabellen: [string, Record<string, unknown>[]][] = [
    ["abnahme_raeume", rows.raeume],
    ["abnahme_positionen", rows.positionen],
    ["abnahme_pruefpunkte", rows.pruefpunkte],
    ["abnahme_maengel", rows.maengel],
    ["abnahme_fotos", rows.fotos],
    ["abnahme_objektfotos", rows.objektfotos ?? []],
    ["abnahme_unterschriften", rows.unterschriften],
    ["abnahme_kundenwuensche", rows.kundenwuensche ?? []],
  ];
  for (const [tabelle, liste] of tabellen) if (liste.length) await pruefe(tabelle, sb.from(tabelle).upsert(liste));

  if (abschluss) {
    await pruefe("Abschluss", sb.from("abnahme_protokolle")
      .update({ status: "abgeschlossen", abgeschlossen_at: doc.abgeschlossenAt, pdf_path: doc.pdfPath, pdf_mail_path: doc.pdfMailPath ?? null })
      .eq("id", doc.id));
    const punkte = baueBehebungsPunkte(doc);
    if (punkte.length) {
      await pruefe("Behebungsliste", sb.from("abnahme_behebung").upsert(punkte.map((p) => punktZuRow(doc.id, p)), { onConflict: "protokoll_id,punkt_key", ignoreDuplicates: true }));
    }
  }
}

/** Regiebericht wie auf dem Tablet angelegt und synchronisiert (Entwurf). */
async function speichereRegie(sb: SupabaseClient, doc: RegieDoc, ma: Mitarbeiter): Promise<void> {
  const rows = regieToRows(doc);
  await pruefe("Regiebericht", sb.from("abnahme_regieberichte").upsert({ ...rows.regie, status: "entwurf", anerkannt_at: null, rev: 1, created_by: ma.id }));
  if (rows.zeilen.length) await pruefe("Regie-Zeilen", sb.from("abnahme_regie_zeilen").upsert(rows.zeilen));
}

// ─── Die drei Testfälle ──────────────────────────────────────────────────────

const GARDEROBE = [{ de: "Schubladen Funktion", en: "Drawers function" }, { de: "Türen Öffnung / Öffnungswinkelbegrenzer", en: "Doors opening / opening angle limiter" }, { de: "LED-Beleuchtung", en: "LED lighting" }, { de: "Oberfläche", en: "Surface" }, { de: "geputzt", en: "Cleaned" }];
const SCHRANK = [{ de: "Schubladen Funktion", en: "Drawers function" }, { de: "Türen Öffnung / Öffnungswinkelbegrenzer", en: "Doors opening / opening angle limiter" }, { de: "Oberfläche", en: "Surface" }, { de: "geputzt", en: "Cleaned" }];
const REGAL = [{ de: "LED-Beleuchtung", en: "LED lighting" }, { de: "Oberfläche", en: "Surface" }, { de: "geputzt", en: "Cleaned" }];
const HANDLAUF = [{ de: "Befestigung / Stabilität", en: "Fixing / stability" }, { de: "Oberfläche", en: "Surface" }, { de: "geputzt", en: "Cleaned" }];

/** 1: in Arbeit, 3 Räume, 2 offene Mängel, 2 vor Ort behobene Punkte (Raum-Bemerkung), keine Kundenwünsche. */
function berger(ma: Mitarbeiter): Bau {
  const b = new Bau({
    kunde: `${TEST_PRAEFIX}Familie Berger`, kommissionNr: "999901", projekt: "Einbaumöbel Einfamilienhaus (Testdaten)", titel: "Abnahme EG/OG",
    ort: "Musterhausen", kundeEmail: "berger@example.com", status: "in_arbeit", beginnAt: iso(jetzt - 2 * STUNDE),
    bemerkung: "Testdaten – fiktiver Kunde zum Ausprobieren auf dem iPad.",
    teilnehmer: [{ name: "Jana Berger (Testdaten)", rolle: "Kundin" }, { name: ma.name, rolle: "Mitarbeiter", employeeId: ma.id }],
  }, ma);
  const flur = b.raum("Flur", "EG", "Eiche geölt, Fronten Lack weiß matt");
  const wohnen = b.raum("Wohnen", "EG", "Eiche geölt");
  const schlafen = b.raum("Schlafen", "OG", "Lack weiß matt");
  const garderobe = b.position(flur, { titel: "Garderobe mit Sitzbank", menge: "1", einheit: "Stk", pruefpunkte: GARDEROBE });
  b.position(flur, { titel: "Handlauf Treppe", menge: "4,2", einheit: "lfm", pruefpunkte: HANDLAUF });
  const schrank = b.position(wohnen, { titel: "Einbauschrank Nische", menge: "1", einheit: "Stk", pruefpunkte: SCHRANK });
  b.position(wohnen, { titel: "Wandregal", menge: "1", einheit: "Stk", pruefpunkte: REGAL });
  b.position(wohnen, { titel: "TV-Sideboard", menge: "1", einheit: "Stk", langtext: "Sideboard hängend, 2 Klappen, Kabeldurchlass." });
  b.position(schlafen, { titel: "Kleiderschrank", menge: "1", einheit: "Stk", pruefpunkte: SCHRANK });
  b.position(schlafen, { titel: "Nachttisch", menge: "2", einheit: "Stk" });
  b.position(schlafen, { titel: "Kopfteil Bett", menge: "1", einheit: "Stk" });

  b.mangel(b.ref(garderobe, "Oberfläche"), "Kratzer an der linken Tür, ca. 3 cm, auf Augenhöhe.", { frist: datum(jetzt + 14 * TAG), fotos: [1] });
  b.mangel(b.ref(schrank, "Türen Öffnung / Öffnungswinkelbegrenzer"), "Rechte Tür schleift unten am Boden.", { frist: datum(jetzt + 14 * TAG), fotos: [2] });
  b.alleIo(flur);
  b.alleIo(wohnen);
  b.doc = {
    ...b.doc,
    raeume: b.doc.raeume.map((r) =>
      r.id === wohnen ? { ...r, bemerkung: "Vor Ort behoben: TV-Sideboard, Klappe links hing durch – Scharnier nachjustiert." }
        : r.id === schlafen ? { ...r, bemerkung: "Vor Ort behoben: Nachttisch, Schubkasten lief schwer – Dämpfer getauscht." } : r),
  };
  // Schlafen: nur der Nachttisch ist geprüft (i. O. nach Behebung vor Ort), der Rest ist noch offen.
  b.io(b.ref(b.doc.positionen.find((p) => p.titel === "Nachttisch")!));
  return b;
}

/** 2: in Arbeit mit vielen offenen Punkten, 2 Räume, 6 offene Mängel, 2 Kundenwünsche (mit / ohne Raum und Position). */
function sommer(ma: Mitarbeiter): Bau {
  const b = new Bau({
    kunde: `${TEST_PRAEFIX}Praxis Dr. Sommer`, projekt: "Praxisausbau Empfang/Behandlung (Testdaten)", titel: "Teilabnahme Praxis",
    ort: "Musterhausen", kundeEmail: "praxis-sommer@example.com", status: "in_arbeit", beginnAt: iso(jetzt - 3 * STUNDE),
    bemerkung: "Testdaten – fiktiver Kunde zum Ausprobieren auf dem iPad.",
    teilnehmer: [{ name: "Dr. Lena Sommer (Testdaten)", rolle: "Kundin" }],
  }, ma);
  const empfang = b.raum("Empfang", "EG", "HPL weiß, Kanten Eiche");
  const behandlung = b.raum("Behandlung 1", "EG", "HPL weiß");
  const theke = b.position(empfang, { titel: "Empfangstheke", menge: "1", einheit: "Stk", pruefpunkte: [{ de: "Oberfläche", en: "Surface" }, { de: "Schubladen Funktion", en: "Drawers function" }, { de: "LED-Beleuchtung", en: "LED lighting" }, { de: "geputzt", en: "Cleaned" }] });
  const paneel = b.position(empfang, { titel: "Wandpaneel hinter Theke", menge: "6,5", einheit: "m²" });
  b.position(empfang, { titel: "Garderobe Wartebereich", menge: "1", einheit: "Stk", pruefpunkte: GARDEROBE });
  const haenge = b.position(behandlung, { titel: "Hängeschrank", menge: "3", einheit: "Stk", pruefpunkte: SCHRANK });
  const platte = b.position(behandlung, { titel: "Arbeitsplatte mit Waschbecken-Ausschnitt", menge: "2,4", einheit: "lfm" });
  const unter = b.position(behandlung, { titel: "Unterschrank", menge: "2", einheit: "Stk", pruefpunkte: SCHRANK });

  b.mangel(b.ref(theke, "Oberfläche"), "Fuge an der Stoßkante links offen.", { frist: datum(jetzt + 10 * TAG), fotos: [3] });
  b.mangel(b.ref(theke, "LED-Beleuchtung"), "LED-Streifen unter der Thekenplatte flackert.", { frist: datum(jetzt + 7 * TAG) });
  b.mangel(b.ref(paneel), "Abschlussleiste oben fehlt.", { art: "fehlt" });
  b.mangel(b.ref(haenge, "Türen Öffnung / Öffnungswinkelbegrenzer"), "Mittlere Tür hängt ca. 2 mm tiefer.", { frist: datum(jetzt + 10 * TAG), fotos: [4] });
  b.mangel(b.ref(platte), "Silikonfuge am Becken unsauber.", { verantwortlich: "extern", firma: "Muster Sanitär GmbH (fiktiv)" });
  b.mangel(b.ref(unter, "Schubladen Funktion"), "Obere Schublade läuft schwer.", { frist: datum(jetzt + 10 * TAG) });

  b.wunsch("Zusätzliche Steckdosenleiste in der Theke", empfang, "Empfangstheke, linke Seite", 1);
  b.wunsch("Angebot für zwei weitere Sitzbänke im Wartebereich", null, "");
  return b;
}

/** 3: abgeschlossen und unterschrieben, PDF erzeugt, alle Mängel in der Behebungsliste erledigt. */
function talblick(ma: Mitarbeiter): Bau {
  const beginn = jetzt - 3 * TAG - 4 * STUNDE;
  const b = new Bau({
    kunde: `${TEST_PRAEFIX}Hotel Talblick`, projekt: "Möblierung Rezeption und Zimmer 101 (Testdaten)", titel: "Schlussabnahme",
    ort: "Musterhausen", kundeEmail: "talblick@example.com", status: "in_arbeit", beginnAt: iso(beginn),
    bemerkung: "Testdaten – fiktiver Kunde zum Ausprobieren auf dem iPad.", abnehmerName: "Martina Kessler (Testdaten)",
    teilnehmer: [{ name: "Martina Kessler (Testdaten)", rolle: "Hotelleitung" }, { name: ma.name, rolle: "Mitarbeiter", employeeId: ma.id }],
  }, ma);
  const rezeption = b.raum("Rezeption", "EG", "Nussbaum furniert");
  const zimmer = b.raum("Zimmer 101", "1. OG", "Eiche natur");
  const tresen = b.position(rezeption, { titel: "Rezeptionstresen", menge: "1", einheit: "Stk", pruefpunkte: [{ de: "Oberfläche", en: "Surface" }, { de: "Schubladen Funktion", en: "Drawers function" }, { de: "LED-Beleuchtung", en: "LED lighting" }] });
  b.position(rezeption, { titel: "Prospektregal", menge: "1", einheit: "Stk", pruefpunkte: REGAL });
  b.position(zimmer, { titel: "Kleiderschrank", menge: "1", einheit: "Stk", pruefpunkte: SCHRANK });
  const ablage = b.position(zimmer, { titel: "Kofferablage", menge: "1", einheit: "Stk" });
  const tisch = b.position(zimmer, { titel: "Schreibtisch", menge: "1", einheit: "Stk", pruefpunkte: [{ de: "Schubladen Funktion", en: "Drawers function" }, { de: "Oberfläche", en: "Surface" }] });

  b.mangel(b.ref(tresen, "Oberfläche"), "Kleine Abplatzung an der Front rechts unten.", { frist: datum(beginn + 7 * TAG), fotos: [2] });
  b.mangel(b.ref(ablage), "Wandpuffer fehlt.", { art: "fehlt" });
  b.mangel(b.ref(tisch, "Schubladen Funktion"), "Schublade schließt nicht vollständig.", { frist: datum(beginn + 7 * TAG), fotos: [4] });
  b.alleIo(rezeption);
  b.alleIo(zimmer);
  b.unterschrift("schluss_kunde", "Martina Kessler (Testdaten)", "Kunde", iso(beginn + 2 * STUNDE));
  b.unterschrift("schluss_mitarbeiter", ma.name, "Mitarbeiter", iso(beginn + 2 * STUNDE + 60_000));
  return b;
}

function regieBerger(ma: Mitarbeiter): RegieDoc {
  const heute = datum(jetzt);
  let doc = neuesRegieDoc({
    kommissionNr: "999901", kunde: `${TEST_PRAEFIX}Familie Berger`, sprache: "de", mitarbeiterId: ma.id, mitarbeiterName: ma.name, heute,
    vorbelegung: { name: "Familie Berger (Testdaten)", strasse: "Am Testweg 3", ort: "12345 Musterhausen", kundeEmail: "berger@example.com" },
  });
  doc = { ...doc, beschreibung: "Testdaten – Zusatzarbeiten außerhalb des Auftrags." };
  const zeilen: Partial<RegieDoc["zeilen"][number]>[] = [
    { datum: datum(jetzt - TAG), text: "Sockelleiste Flur angepasst und neu befestigt", menge: "3,5 lfm", stdMonteur: 1.5, km: 24 },
    { datum: datum(jetzt - TAG), text: "Zusätzlicher Fachboden Einbauschrank zugeschnitten", menge: "1 Stk", laenge: "780", breite: "560", staerke: "19", stdMeister: 0.5, stdLehrling: 1 },
    { datum: heute, text: "Türdämpfer Kleiderschrank nachgerüstet", menge: "4 Stk", stdMonteur: 1, stdHelfer: 0.5 },
  ];
  for (const z of zeilen) doc = { ...doc, zeilen: [...doc.zeilen, { ...neueZeile(doc, heute), ...z }] };
  return doc;
}

// ─── Ablauf ──────────────────────────────────────────────────────────────────

async function main() {
  const sb = adminClient();
  const name = argument("mitarbeiter");
  if (!name) throw new Error('Bitte den durchführenden Mitarbeiter angeben: --mitarbeiter "Vorname Nachname"');
  const e = await pruefe("Mitarbeiter", sb.from("employees").select("id,name,is_active").eq("name", name));
  const aktiv = (e ?? []).filter((x) => x.is_active !== false);
  if (aktiv.length !== 1) throw new Error(`Mitarbeiter „${name}“ nicht eindeutig gefunden (${aktiv.length} Treffer).`);
  const ma: Mitarbeiter = { id: aktiv[0].id as string, name: aktiv[0].name as string };

  const [vorhP, vorhR] = await Promise.all([
    sb.from("abnahme_protokolle").select("id", { count: "exact", head: true }).like("kunde", TEST_LIKE),
    sb.from("abnahme_regieberichte").select("id", { count: "exact", head: true }).like("kunde", TEST_LIKE),
  ]);
  if ((vorhP.count ?? 0) + (vorhR.count ?? 0) > 0) {
    throw new Error(`Es gibt schon Testdaten (${vorhP.count ?? 0} Protokolle, ${vorhR.count ?? 0} Regieberichte). Erst scripts/delete-test-abnahmen.ts ausführen.`);
  }

  const ergebnis: Ergebnis[] = [];

  const b1 = berger(ma);
  await speichereProtokoll(sb, b1, ma);
  ergebnis.push({ kunde: b1.doc.kunde, typ: "Abnahme", id: b1.doc.id, status: "in Arbeit", details: `3 Räume, ${b1.doc.positionen.length} Positionen, 2 offene Mängel, 2 vor Ort behoben` });

  const r1 = regieBerger(ma);
  await speichereRegie(sb, r1, ma);
  ergebnis.push({ kunde: r1.kunde, typ: "Regiebericht", id: r1.id, status: "Entwurf", details: `${r1.zeilen.length} Zeilen, Kommission ${r1.kommissionNr}` });

  const b2 = sommer(ma);
  await speichereProtokoll(sb, b2, ma);
  ergebnis.push({ kunde: b2.doc.kunde, typ: "Abnahme", id: b2.doc.id, status: "in Arbeit", details: `2 Räume, 6 offene Mängel, ${b2.doc.kundenwuensche?.length ?? 0} Kundenwünsche` });

  const b3 = talblick(ma);
  const abgeschlossenAt = iso(Date.parse(b3.doc.beginnAt!) + 2 * STUNDE + 5 * 60_000);
  await b3.abschliessen(abgeschlossenAt);
  await speichereProtokoll(sb, b3, ma);
  // Behebungsliste: alle Punkte abgehakt (wie „behoben“ auf /abnahme/protokoll/<id>/behebung).
  await pruefe("Behebung abhaken", sb.from("abnahme_behebung")
    .update({ behoben_at: iso(Date.parse(abgeschlossenAt) + 2 * TAG), behoben_von: ma.id })
    .eq("protokoll_id", b3.doc.id));
  ergebnis.push({ kunde: b3.doc.kunde, typ: "Abnahme", id: b3.doc.id, status: "abgeschlossen", details: `3 Mängel, alle behoben, PDF + Online-Link ${publicUrl(b3.doc.publicToken!)}` });

  console.log("\nAngelegt:");
  console.table(ergebnis);
}

main().catch((e) => {
  console.error(`\nAbgebrochen: ${e instanceof Error ? e.message : e}`);
  console.error("Teilweise angelegte Daten entfernt scripts/delete-test-abnahmen.ts.");
  process.exit(1);
});

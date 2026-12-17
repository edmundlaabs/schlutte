/**
 * Gemeinsames Dokumentmodell für Abnahmeprotokoll und Regiebericht.
 * Dieselbe Struktur liegt in IndexedDB (offline), wird für das PDF gelesen und beim Sync
 * in die abnahme_*-Tabellen abgebildet (lib/abnahme/mapping.ts).
 * Alle IDs sind clientseitig erzeugte UUIDs.
 */

export type Sprache = "de" | "en";
export type PruefStatus = "offen" | "io" | "mangel" | "fehlt" | "nicht_pruefbar";
export type ProtokollStatus = "entwurf" | "bereit" | "in_arbeit" | "abgeschlossen";
/** Herkunft eines Protokolls: Profacto-Import, von Hand angelegt oder aus einer Protokoll-Vorlage. */
export type Quelle = "profacto" | "manuell" | "vorlage";
/** „raum“ und „position“ gibt es seit 1.8.0 nicht mehr neu; Altdaten werden weiter gelesen (aber nicht angezeigt/verlangt). */
export type Bezug = "raum" | "position" | "schluss_kunde" | "schluss_mitarbeiter";

/** Rollen der Teilnehmer im Abschluss (seit 1.12.0). Ältere Einträge haben freie Rollen („Monteur“, „Kunde / Gast“). */
export const TEILNEHMER_ROLLEN = ["Kunde", "Bauherr", "Projektleiter", "Architekt", "Sonstige"] as const;
export type TeilnehmerRolle = (typeof TEILNEHMER_ROLLEN)[number];
/** E-Mail seit 1.12.0 (optional): Empfänger des Protokolls. */
export type Teilnehmer = { name: string; rolle?: string; employeeId?: string; email?: string };
/** Weitere Mitarbeiter bei der Abnahme (seit 1.12.0): erscheinen im PDF, unterschreiben nicht. */
export type WeitererMitarbeiter = { employeeId: string | null; name: string };
/** Abnahme oder Teilabnahme (seit 1.12.0); Altdaten = „abnahme“. */
export type AbnahmeArt = "abnahme" | "teilabnahme";

export type Raum = {
  id: string;
  sort: number;
  name: string;
  etage: string;
  materialText: string;
  bemerkung: string;
};

export type Pruefpunkt = {
  id: string;
  sort: number;
  textDe: string;
  textEn: string;
  status: PruefStatus;
  bemerkung: string;
};

export type Position = {
  id: string;
  raumId: string | null;
  sort: number;
  nr: string;
  menge: string;
  einheit: string;
  artikel: string;
  titel: string;
  langtext: string;
  relevant: boolean;
  vorlageId: string | null;
  status: PruefStatus;
  bemerkung: string;
  pruefpunkte: Pruefpunkt[];
  /** Seit 1.16.0: auf Kulanz ausgeführt. Fehlt bei älteren Geräten/Ständen (= nein, Spalte bleibt unangetastet). */
  kulanz?: boolean;
};

export type Mangel = {
  id: string;
  raumId: string | null;
  positionId: string | null;
  pruefpunktId: string | null;
  sort: number;
  text: string;
  frist: string; // JJJJ-MM-TT oder ""
  erledigtAt: string | null;
  /** Wer behebt den Mangel? Fehlt bei Altdaten (= nicht zugeordnet). Seit 1.9.0. */
  verantwortlich?: Verantwortlich | null;
  /** Bei „extern“: Firma/Gewerk (optional). */
  verantwortlichFirma?: string;
};

export type Verantwortlich = "intern" | "extern";

/** Foto eines Kundenwunsches/Nachtrags (1600-px-Variante + Vorschau; seit 1.13.0 auch Original). */
export type KundenwunschFoto = { id: string; path: string | null; pathThumb?: string | null; pathOriginal?: string | null; breite: number; hoehe: number; aufgenommenAt: string };

/** Zusatzwunsch des Kunden während der Abnahme („Nachtrag kundenseitig“) – kein Mangel, nicht in der Mängelstatistik. */
export type Kundenwunsch = {
  id: string;
  sort: number;
  text: string;
  raumId: string | null;
  /** Position/Stelle als Freitext (optional). */
  position: string;
  /** Altes Einzelfoto (Spalten foto_* am Kundenwunsch). Neue Fotos kommen nach `fotos`. */
  foto: KundenwunschFoto | null;
  /** Seit 1.13.0: weitere Fotos (Tabelle abnahme_kundenwunsch_fotos). Fehlt bei älteren Geräten → Server behält seine Fotos. */
  fotos?: KundenwunschFoto[];
  /** Seit 1.13.0: Nachtragsnummer (NT<nr>), fest je Kommission. null/fehlt = noch keine. */
  nr?: number | null;
  /** true = auf dem Gerät vergeben, vom Server noch nicht bestätigt. */
  nrVorlaeufig?: boolean;
  /** Ursprünglicher Nachtrag (Übernahme in die 2. Abnahme behält die Nummer). Fehlt = eigene ID. */
  ursprungId?: string | null;
};

export type Foto = {
  id: string;
  mangelId: string;
  /** Storage-Pfad, sobald hochgeladen. Der Blob liegt bis dahin in IndexedDB. */
  path: string | null;
  /** Neue Varianten (ab 1.7.0). Fehlen bei alten Fotos: dann gilt überall `path` als Fallback. */
  pathOriginal?: string | null;
  pathThumb?: string | null;
  breite: number;
  hoehe: number;
  aufgenommenAt: string;
};

/** Foto des Objekts (Position), auch bei „i. O.“ – nicht an einen Mangel gebunden. */
export type ObjektFoto = {
  id: string;
  positionId: string;
  /** Seit 1.12.0: Foto gehört zu einem Prüfpunkt der Position. Fehlt/leer = Foto an der Position (Altdaten). */
  pruefpunktId?: string | null;
  /** Storage-Pfad, sobald hochgeladen. Der Blob liegt bis dahin in IndexedDB. */
  path: string | null;
  pathOriginal?: string | null;
  pathThumb?: string | null;
  breite: number;
  hoehe: number;
  aufgenommenAt: string;
};

export type Unterschrift = {
  id: string;
  bezug: Bezug;
  bezugId: string | null;
  name: string;
  rolle: string;
  bildPath: string | null;
  zeitpunkt: string;
};

export type ProtokollDoc = {
  id: string;
  commissionId: string | null;
  /** Leer = ohne Kommission (Kleinauftrag); in der Datenbank NULL. */
  kommissionNr: string;
  kunde: string;
  projekt: string;
  titel: string;
  ort: string;
  sprache: Sprache;
  status: ProtokollStatus;
  quelle: Quelle;
  version: number;
  parentId: string | null;
  mitarbeiterId: string | null;
  mitarbeiterName: string;
  teilnehmer: Teilnehmer[];
  kundeEmail: string;
  kopieEmail: string;
  bemerkung: string;
  beginnAt: string | null;
  abgeschlossenAt: string | null;
  originalPath: string | null;
  pdfPath: string | null;
  /** Öffentlicher Link (/p/<token>); entsteht beim Abschluss auf dem Gerät. Fehlt bei älteren Dokumenten. */
  publicToken?: string | null;
  publicAktiv?: boolean;
  publicErstelltAt?: string | null;
  publicWiderrufenAt?: string | null;
  rev: number;
  /** Seit 1.9.0 (alle optional: Altdaten lesen sie als leer/false). */
  kundenwuensche?: Kundenwunsch[];
  /** Seit 1.13.0, nur auf dem Gerät: höchste NT-Nummer des Zählschlüssels beim letzten Laden/Sync (vorläufige Nummern offline). */
  ntHoechste?: number;
  /**
   * Seit 1.26.3, nur auf dem Gerät: von Hand angepasstes Datum der Abnahme (Abschluss-Seite). Wird beim Abschließen zu
   * `abgeschlossenAt`, damit Listen, PDF, Mail und Dateinamen überall dasselbe Datum zeigen. Leer = Zeitpunkt des Abschlusses.
   */
  abnahmeAm?: string | null;
  /** Name des Kunden / Abnehmers (Abschluss); leer = Kunde aus dem Kopf. */
  abnehmerName?: string;
  pflegeanleitung?: boolean;
  /** Seit 1.12.0 (optional, Altdaten = leer/false/„abnahme“). */
  grabnerordner?: boolean;
  weitereMitarbeiter?: WeitererMitarbeiter[];
  abnahmeArt?: AbnahmeArt;
  /** Kopie des Versands an info@grabner.design. */
  kopieInfo?: boolean;
  /** 2. Abnahme: ID des ursprünglichen Protokolls (nicht zu verwechseln mit `parentId` der Nachtrags-Versionen). */
  folgeVon?: string | null;
  /** Komprimiertes PDF für den E-Mail-Versand. */
  pdfMailPath?: string | null;
  raeume: Raum[];
  positionen: Position[];
  maengel: Mangel[];
  fotos: Foto[];
  /** Objektfotos je Position; fehlt bei Dokumenten, die vor Version 1.5 angelegt wurden. */
  objektFotos?: ObjektFoto[];
  unterschriften: Unterschrift[];
};

export type Vorlage = {
  id: string;
  moebeltyp: string;
  titelDe: string;
  titelEn: string;
  punkte: { de: string; en: string }[];
  aktiv: boolean;
  sort: number;
};

/** Position einer Protokoll-Vorlage. Prüfpunkte = Möbeltyp-Vorlage (falls vorlageId) plus eigene. */
export type VorlagePosition = {
  titel: string;
  einheit: string;
  beschreibung: string;
  vorlageId: string | null;
  pruefpunkte: { de: string; en: string }[];
};

export type VorlageRaum = {
  name: string;
  etage: string;
  materialText: string;
  positionen: VorlagePosition[];
};

export type ProtokollVorlage = {
  id: string;
  titelDe: string;
  titelEn: string;
  beschreibung: string;
  raeume: VorlageRaum[];
  aktiv: boolean;
  sort: number;
};

/** Eine Regiebericht-Zeile. Stunden je Rolle in 0,5er-Schritten. */
export type RegieZeile = {
  id: string;
  pos: number;
  datum: string;
  text: string;
  menge: string;
  laenge: string;
  breite: string;
  staerke: string;
  km: number | null;
  stdMeister: number;
  stdMonteur: number;
  stdLehrling: number;
  stdHelfer: number;
  /** Übernommen aus der Mängelliste: Zeile in `abnahme_behebung` (seit 1.18.0; alte Dokumente ohne Feld = null). */
  behebungId: string | null;
};

export type RegieDoc = {
  id: string;
  commissionId: string | null;
  kommissionNr: string;
  kunde: string;
  name: string;
  strasse: string;
  ort: string;
  telefon: string;
  datum: string;
  beschreibung: string;
  sprache: Sprache;
  status: "entwurf" | "abgeschlossen";
  mitarbeiterId: string | null;
  mitarbeiterName: string;
  unterschriftPath: string | null;
  unterschriftName: string;
  anerkanntAt: string | null;
  kundeEmail: string;
  kopieEmail: string;
  pdfPath: string | null;
  rev: number;
  zeilen: RegieZeile[];
};

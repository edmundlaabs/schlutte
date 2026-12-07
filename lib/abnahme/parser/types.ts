/** Ein Textstück einer PDF-Seite. y = Grundlinie, von oben gemessen (pt). */
export type TextItem = { str: string; x: number; y: number; bold: boolean };

export type PdfPage = { height: number; items: TextItem[] };

export type PositionTyp = "raum" | "abnahme" | "ausgeblendet";

export type ParsedPosition = {
  /** Laufende Nummer in der Datei (eindeutig, Profacto-Nr kann doppelt sein). */
  index: number;
  nr: string;
  menge: string | null;
  einheit: string | null;
  artikel: string | null;
  titel: string;
  langtext: string;
  typ: PositionTyp;
  /** Titel des zuletzt davor stehenden Raums (null = vor dem ersten Raum). */
  raum: string | null;
  /** Grund für „ausgeblendet“. */
  grund?: "artikel" | "mehrpreis" | "minderpreis" | "krankosten";
  /** Nur bei Räumen aus der Auftragsbestätigung: abgespaltene Etage („2. OG“). Alter Parser: fehlt. */
  etage?: string;
  /** Position wird auf Kulanz ausgeführt (Auftragsbestätigung: eigene Zeile „Kulanz“). */
  kulanz?: boolean;
};

/** Welches Profacto-Dokument eingelesen wurde. Später ggf. auch "angebot" (gleiches Layout). */
export type ProfactoFormat = "positionsliste" | "auftragsbestaetigung";

/** Zusätzliche Kopfangaben (nur Auftragsbestätigung). AB-Nr., -Datum, Sachbearbeiter nur zur Anzeige im Import. */
export type ParsedKopf = {
  ort?: string;
  ansprechpartner?: string;
  abNr?: string;
  abDatum?: string;
  sachbearbeiter?: string;
};

export type ParsedList = {
  kommissionNr: string;
  projekt: string;
  kunde: string;
  positionen: ParsedPosition[];
  warnings: string[];
  /** Erkanntes Format (fehlt = Positionsliste, wie vor 1.16.0). */
  format?: ProfactoFormat;
  kopf?: ParsedKopf;
};

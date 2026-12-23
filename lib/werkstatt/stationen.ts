/** Stationen auf dem internen Palettenlabel (Laufzettel), in Druckreihenfolge. */
export const STATIONS = [
  "Zuschnitt",
  "CNC Bearbeitung",
  "Kantenbearbeitung",
  "Furnier / Oberfläche",
  "Lackiererei",
  "Montage Korpus",
  "Endkontrolle",
  "Verpackung · Versand",
];

/** Alte Stationsnamen → aktueller Name (für bereits gespeicherte Dokumente). */
export const LEGACY_STATION_NAMES: Record<string, string> = {
  "CNC · Bohrungen": "CNC Bearbeitung",
};

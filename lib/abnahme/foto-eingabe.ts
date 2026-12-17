/**
 * Foto-Eingabe der Abnahme (1.26.1): ein Weg für alle Stellen, an denen Fotos hinzukommen (Mangel, Objektfoto je Position
 * und Prüfpunkt, Nachtrag, Nachher-Foto der Behebung).
 *
 * Zwei Dateifelder, nie eins für beides: `capture` zwingt Android/Chrome direkt in die Kamera (keine Galerie, kein
 * Ordner). Deshalb hat das Kamera-Feld `capture`, das Ordner-Feld nicht. Ohne DOM, damit es testbar bleibt.
 */

/** Fallback der eigenen Kameraansicht (System-Kamera). */
export const KAMERA_EINGABE = { type: "file", accept: "image/*", capture: "environment", multiple: true } as const;

/** „Aus Ordner wählen“: Galerie, Dateien-App, Ordner. Ausdrücklich ohne `capture`. */
export const ORDNER_EINGABE = { type: "file", accept: "image/*", multiple: true } as const;

/** Liest die gewählten Dateien und leert das Feld, damit dieselbe Datei erneut gewählt werden kann. */
export function dateienAus(feld: { files: ArrayLike<File> | null; value: string }): File[] {
  const d = Array.from(feld.files ?? []);
  feld.value = "";
  return d;
}

type DateiInfo = { name: string; type: string; size: number };

/** HEIC/HEIF (iPhone, manche Android-Kameras): am Typ oder, wenn der fehlt, an der Endung erkennbar. */
export function istHeic(d: Pick<DateiInfo, "name" | "type">): boolean {
  return /^image\/hei[cf](-sequence)?$/i.test(d.type) || /\.hei[cf]$/i.test(d.name);
}

/** Ab dieser Größe nennt die Meldung die Dateigröße als wahrscheinliche Ursache. */
export const GROSS_BYTES = 25 * 1024 * 1024;

const mb = (bytes: number) => (bytes / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 0 });

/** Verständliche Meldung, wenn ein Foto auf dem Gerät nicht geöffnet werden kann (nie stillschweigend ablehnen). */
export function fotoFehlerText(d: DateiInfo): string {
  const name = d.name ? `„${d.name}“` : "Das Foto";
  if (istHeic(d)) {
    return `${name} ist im HEIC-Format und lässt sich auf diesem Gerät nicht öffnen. Bitte als JPEG speichern oder teilen (oder die Kamera auf „Kompatibel/JPEG“ stellen) und erneut wählen.`;
  }
  if (d.type && !d.type.startsWith("image/")) return `${name} ist kein Foto. Bitte eine Bilddatei (JPEG oder PNG) wählen.`;
  if (d.size >= GROSS_BYTES) return `${name} ist mit ${mb(d.size)} MB zu groß für dieses Gerät. Bitte eine kleinere Fassung wählen.`;
  return `${name} ließ sich nicht öffnen. Bitte ein anderes Foto (JPEG oder PNG) wählen.`;
}

/** Fehler beim Öffnen eines Fotos; die Meldung ist schon für die Anzeige gedacht. */
export class FotoLesenFehler extends Error {
  constructor(d: DateiInfo) {
    super(fotoFehlerText(d));
    this.name = "FotoLesenFehler";
  }
}

/** Anzeige-Text zu einem Fehler bei der Foto-Verarbeitung: eigene Meldung, sonst allgemein. */
export function fotoFehlerAnzeige(e: unknown): string {
  return e instanceof FotoLesenFehler ? e.message : "Das Foto konnte nicht verarbeitet werden.";
}

/** Dateiübersicht je Kommission: reine Logik (Größen, Gruppierung, Hinweise). Liest nichts, schreibt nichts. */

export const GROSS_BYTES = 50 * 1024 * 1024;

export type DateiArt = "intern" | "mail" | "historie" | "original" | "regie" | "nachtragsliste";
export type DateiEintrag = { art: DateiArt; label: string; datum: string; size: number | null; href: string; ansehenHref: string; hinweis: string };
export type FotoSumme = { anzahl: number; bytes: number };
export type DateiGruppe = {
  key: string;
  titel: string;
  datum: string;
  status: string;
  link: string;
  aktuell: DateiEintrag[];
  aelter: DateiEintrag[];
  fotos: FotoSumme;
  /** Nachher-Fotos der Mängelliste (seit 1.12.0, unter `behebung/`); fehlt bei älteren Aufrufern. */
  nachher?: FotoSumme;
};

/** Eine Nachkommastelle, deutsches Komma: „12,3 MB“, kleine Dateien in KB. */
export function formatGroesse(bytes: number | null): string {
  if (bytes === null) return "–";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("de-DE")} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

export function grossHinweis(size: number | null, art: DateiArt): string {
  if (size === null || size <= GROSS_BYTES) return "";
  return art === "mail" ? "" : "groß – für Mail die Mail-Fassung nutzen";
}

/** Fotos gesamt (nur Summe): zählt 1600-px-Dateien, Bytes aller Varianten (Vorschau, 1600 px, Original). */
export function fotoSumme(objekte: readonly { name: string; size: number }[], ordner: "fotos" | "behebung" = "fotos"): FotoSumme {
  let anzahl = 0;
  let bytes = 0;
  const muster = ordner === "fotos" ? /\/fotos\/[^/]+\.jpg$/ : /\/behebung\/[^/]+\.jpg$/;
  for (const o of objekte) {
    if (!muster.test(o.name)) continue;
    bytes += o.size;
    if (!/\.(thumb|orig)\.jpg$/.test(o.name)) anzahl++;
  }
  return { anzahl, bytes };
}

export const summeBytes = (gruppen: readonly DateiGruppe[]): number =>
  gruppen.reduce((n, g) => n + g.fotos.bytes + (g.nachher?.bytes ?? 0) + [...g.aktuell, ...g.aelter].reduce((m, d) => m + (d.size ?? 0), 0), 0);

export const anzahlDateien = (gruppen: readonly DateiGruppe[]): number =>
  gruppen.reduce((n, g) => n + g.aktuell.length + g.aelter.length + (g.fotos.anzahl > 0 ? 1 : 0), 0);

/** Neueste Gruppe zuerst. */
export const sortiereGruppen = (gruppen: readonly DateiGruppe[]): DateiGruppe[] => [...gruppen].sort((a, b) => b.datum.localeCompare(a.datum));

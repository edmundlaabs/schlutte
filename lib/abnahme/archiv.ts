/** Gesamtpaket (ZIP) und Originalbilder: reine Logik. Liest nichts, schreibt nichts. */

export const MAX_ZIP_BYTES = 1024 * 1024 * 1024;

export type ArchivDok = { id: string; typ: "abnahme" | "regie"; datum: string; status: string };
export type ArchivObjekt = { dok_id: string; name: string; size: number };
export type ArchivDatei = { storage: string; zip: string; size: number; original: boolean };
export type ArchivLog = { aktion: "zip" | "originale_geloescht"; nutzer_name: string; created_at: string; dateien: number; bytes: number };

export const istOriginalFoto = (name: string): boolean => /\/fotos\/[^/]+\.orig\.jpg$/.test(name);
const istVorschau = (name: string): boolean => /\.thumb\.jpg$/.test(name);

export const sauber = (s: string): string => s.replace(/[^\p{L}\p{N}._ –-]+/gu, "_").replace(/\s+/g, " ").trim() || "Datei";

/** Ordner- und Dateiname des Pakets: „Kommission 260106 – Stadt Kandern“. */
export function paketName(nr: string | null, kunde: string): string {
  return sauber(`${nr?.trim() ? `Kommission ${nr.trim()}` : "Ohne Kommission"} – ${kunde}`);
}

/** Dateiliste des Pakets: alle Objekte der Dokumente (ohne Vorschaubilder), mit sprechendem Pfad im ZIP. */
export function bauePlan(ordner: string, dokumente: readonly ArchivDok[], objekte: readonly ArchivObjekt[]): ArchivDatei[] {
  const dok = new Map(dokumente.map((d) => [d.id, d]));
  const out: ArchivDatei[] = [];
  for (const o of objekte) {
    const d = dok.get(o.dok_id);
    if (!d || istVorschau(o.name)) continue;
    const rest = o.name.split("/").slice(2).join("/");
    if (!rest) continue;
    const unter = `${d.typ === "abnahme" ? "Abnahme" : "Regiebericht"}_${d.datum.slice(0, 10)}_${d.id.slice(0, 8)}`;
    out.push({ storage: o.name, zip: `${sauber(ordner)}/${unter}/${rest}`, size: o.size, original: istOriginalFoto(o.name) });
  }
  return out.sort((a, b) => a.zip.localeCompare(b.zip, "de"));
}

export type ArchivStatus = {
  zip: ArchivLog | null;
  geloescht: ArchivLog | null;
  /** Löschen der Originale erlaubt: alle Abnahmen abgeschlossen, Paket archiviert, Originale noch vorhanden. */
  kannLoeschen: boolean;
  grund: string;
};

export function archivStatus(dokumente: readonly ArchivDok[], logs: readonly ArchivLog[], originale: number): ArchivStatus {
  const neu = (a: ArchivLog["aktion"]) => [...logs].filter((l) => l.aktion === a).sort((x, y) => y.created_at.localeCompare(x.created_at))[0] ?? null;
  const zip = neu("zip");
  const geloescht = neu("originale_geloescht");
  let grund = "";
  if (originale === 0) grund = "Keine Originalbilder vorhanden.";
  else if (dokumente.some((d) => d.typ === "abnahme" && d.status !== "abgeschlossen")) grund = "Nur bei abgeschlossenen Abnahmen.";
  else if (!zip) grund = "Erst das Gesamtpaket (ZIP) herunterladen.";
  return { zip, geloescht, kannLoeschen: grund === "", grund };
}

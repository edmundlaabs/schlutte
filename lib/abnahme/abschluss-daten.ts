import { fortschritt, relevantePositionen } from "./logic.ts";
import { istGueltigeEmail, parseEmails } from "./emails.ts";
import type { AbnahmeArt, ProtokollDoc, Teilnehmer } from "./types.ts";

/**
 * Abschluss-Angaben seit 1.12.0: Teilnehmer mit Rolle/E-Mail, weitere Mitarbeiter, Empfängerliste, Abnahme/Teilabnahme.
 * Reine Funktionen (offline, getestet); UI in AbschlussView, Versand-Vormerkung in abschluss.ts.
 */

export const INFO_ADRESSE = "info@grabner.design";

/** Mitarbeiter, wie sie offline vorliegen (Liste aus `laden`); `email` fehlt bei älteren Kopien. */
export type MitarbeiterKurz = { id: string; name: string; email?: string | null };

/** Offene Punkte im Sinn der Teilabnahme: Mangel, fehlt oder nicht prüfbar (relevante Positionen) bzw. erfasste Mängel. */
export function hatOffenePunkte(doc: ProtokollDoc): boolean {
  const f = fortschritt(relevantePositionen(doc));
  return f.mangel + f.fehlt + f.nichtPruefbar > 0 || doc.maengel.some((m) => !m.erledigtAt);
}

/**
 * Art des Protokolls. Abgeschlossen: gespeicherter Wert (Altdaten = Abnahme). Offen: Teilabnahme vorausgewählt,
 * sobald offene Punkte da sind (Abnahme bleibt wählbar); ohne offene Punkte nur Abnahme.
 */
export function abnahmeArtVon(doc: ProtokollDoc): AbnahmeArt {
  if (doc.status === "abgeschlossen") return doc.abnahmeArt === "teilabnahme" ? "teilabnahme" : "abnahme";
  if (!hatOffenePunkte(doc)) return "abnahme";
  return doc.abnahmeArt ?? "teilabnahme";
}

/** Titel je Art und Sprache (PDF, Mail-Betreff, Protokollseite, /p/). */
export function protokollTitel(art: AbnahmeArt | null | undefined, sprache: "de" | "en"): string {
  if (art === "teilabnahme") return sprache === "en" ? "Partial acceptance" : "Teilabnahme";
  return sprache === "en" ? "Acceptance record" : "Abnahmeprotokoll";
}

/** Kunde als Teilnehmer vorbefüllen (Rolle „Kunde“), nur wenn noch kein Teilnehmer mit diesem Namen existiert. */
export function mitKundeAlsTeilnehmer(doc: ProtokollDoc): ProtokollDoc {
  const n = doc.kunde.trim();
  if (!n || doc.teilnehmer.some((t) => t.name.trim().toLowerCase() === n.toLowerCase())) return doc;
  return { ...doc, teilnehmer: [{ name: n, rolle: "Kunde" }, ...doc.teilnehmer] };
}

/** Prüft eine optionale Teilnehmer-E-Mail. Leer ist erlaubt. */
export function pruefeTeilnehmerEmail(email: string): string | null {
  const e = email.trim();
  if (!e) return null;
  return istGueltigeEmail(e) ? null : `„${e}“ ist keine gültige E-Mail-Adresse.`;
}

export type EmpfaengerZeile = {
  name: string;
  herkunft: "Teilnehmer" | "Mitarbeiter" | "Kopie" | "Weitere Empfänger";
  email: string | null;
  /** z. B. „keine E-Mail hinterlegt“ oder „doppelt“ */
  hinweis?: string;
};

/**
 * Empfänger des Versands: E-Mails aller Teilnehmer, des durchführenden und der weiteren Mitarbeiter, optional
 * info@grabner.design, dazu Adressen aus dem bisherigen Feld `kundeEmail` (Altdaten). Dubletten entfallen
 * (ohne Groß-/Kleinschreibung); Mitarbeiter ohne E-Mail stehen mit Hinweis in der Liste.
 */
export function empfaengerListe(doc: ProtokollDoc, mitarbeiter: MitarbeiterKurz[]): { zeilen: EmpfaengerZeile[]; adressen: string[] } {
  const zeilen: EmpfaengerZeile[] = [];
  const adressen: string[] = [];
  const gesehen = new Set<string>();
  const nimm = (name: string, herkunft: EmpfaengerZeile["herkunft"], roh: string | null | undefined, ohne?: string) => {
    const email = (roh ?? "").trim();
    if (!email || !istGueltigeEmail(email)) {
      if (ohne) zeilen.push({ name, herkunft, email: null, hinweis: ohne });
      return;
    }
    const k = email.toLowerCase();
    if (gesehen.has(k)) return;
    gesehen.add(k);
    adressen.push(email);
    zeilen.push({ name, herkunft, email });
  };
  const emailVon = (id: string | null | undefined) => (id ? mitarbeiter.find((m) => m.id === id)?.email ?? null : null);

  for (const t of doc.teilnehmer) {
    // Altdaten: Monteure als Teilnehmer (mit employeeId) – deren Adresse kommt aus der Mitarbeiterliste.
    if (t.employeeId && !t.email) nimm(t.name, "Mitarbeiter", emailVon(t.employeeId), "keine E-Mail hinterlegt");
    else nimm(t.name, "Teilnehmer", t.email, "ohne E-Mail");
  }
  if (doc.mitarbeiterName.trim() || doc.mitarbeiterId) nimm(doc.mitarbeiterName || "Durchführender Mitarbeiter", "Mitarbeiter", emailVon(doc.mitarbeiterId), "keine E-Mail hinterlegt");
  for (const m of doc.weitereMitarbeiter ?? []) nimm(m.name, "Mitarbeiter", emailVon(m.employeeId), "keine E-Mail hinterlegt");
  for (const a of parseEmails(doc.kundeEmail)) nimm(a, "Weitere Empfänger", a);
  if (doc.kopieInfo) nimm("Kopie Büro", "Kopie", INFO_ADRESSE);
  return { zeilen, adressen };
}

/** Namen für PDF/Anzeige: „Name (Rolle)“. */
export function teilnehmerText(t: Teilnehmer[], rolleUebersetzen: (r: string) => string = (r) => r): string {
  return t.map((x) => (x.rolle ? `${x.name} (${rolleUebersetzen(x.rolle)})` : x.name)).join(", ");
}

const ROLLEN_EN: Record<string, string> = {
  Kunde: "Customer", Bauherr: "Client", Projektleiter: "Project manager", Architekt: "Architect", Sonstige: "Other",
  Monteur: "Fitter", "Kunde / Gast": "Customer / guest",
};
export const rolleEn = (r: string): string => ROLLEN_EN[r] ?? r;

/**
 * Zeile „Grabnerordner übergeben“ im PDF/auf /p/: bei Protokollen ab 1.12.0 immer (ja/nein), bei Altdaten nur,
 * wenn sie „ja“ wäre – sonst stünde in alten Protokollen ein „Nein“, das damals niemand gefragt hat.
 * Erkennungsmerkmal neuer Abschlüsse: `abnahmeArt` wird seit 1.12.0 beim Abschluss immer gesetzt.
 */
export function zeigeGrabnerordner(doc: ProtokollDoc): boolean {
  return doc.grabnerordner === true || doc.status !== "abgeschlossen" || doc.abnahmeArt !== undefined;
}

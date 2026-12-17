import type { LokalesDokument } from "./offline/db";
import { ladeLokalPdf } from "./pdf/lade";
import type { ProtokollDoc } from "./types";
import { erzeugePublicToken } from "./public-token";
import { abnahmeArtVon, empfaengerListe } from "./abschluss-daten";
import { ladeMitarbeiterLokal } from "./offline/store";
import type { Vorgang } from "../fortschritt";

type Abnahme = Extract<LokalesDokument, { typ: "abnahme" }>;

/**
 * Schließt ein Protokoll ab: Zeitstempel setzen, PDF lokal erzeugen und ablegen (auch offline),
 * dann sperren. Der Sync lädt Daten und PDF hoch und stößt den Versand an.
 */
export async function schliesseProtokollAb(
  doc: ProtokollDoc,
  aendere: (fn: (d: ProtokollDoc) => ProtokollDoc) => void,
  aendereEintrag: (fn: (e: Abnahme) => Abnahme) => void,
  v?: Vorgang
): Promise<void> {
  const jetzt = new Date().toISOString();
  // Der Token entsteht hier auf dem Gerät: das PDF (QR/Link) wird offline erzeugt und braucht ihn sofort.
  const geschlossen: ProtokollDoc = {
    ...doc,
    status: "abgeschlossen",
    // 1.26.3: ein von Hand gesetztes Abnahme-Datum wird der Abschluss-Zeitstempel (überall dasselbe Datum).
    abgeschlossenAt: doc.abnahmeAm ?? jetzt,
    // Art wird beim Abschluss festgeschrieben (Vorauswahl Teilabnahme bei offenen Punkten).
    abnahmeArt: abnahmeArtVon(doc),
    publicToken: doc.publicToken ?? erzeugePublicToken(),
    publicAktiv: true,
    publicErstelltAt: doc.publicToken ? doc.publicErstelltAt ?? jetzt : jetzt,
  };
  v?.melde(2, "PDF-Generator wird geladen");
  const { speicherePdfLokal } = await ladeLokalPdf();
  await speicherePdfLokal(geschlossen, v?.bereich(5, 95));
  v?.melde(96, "Protokoll wird gesperrt");
  aendere(() => geschlossen);
  // Automatischer Versand nach dem Sync an alle Empfänger (Teilnehmer, Mitarbeiter, optional info@, Altfeld kundeEmail).
  // Eine Vormerkung je Adresse; der Schlüssel (unverändert seit 1.10) macht den Versand je Adresse idempotent.
  const { adressen } = empfaengerListe(geschlossen, await ladeMitarbeiterLokal());
  if (adressen.length > 0) {
    aendereEintrag((e) => ({
      ...e,
      versand: [
        ...e.versand,
        ...adressen.map((an) => ({ an, kopie: geschlossen.kopieEmail.trim(), schluessel: `abschluss:${geschlossen.id}:v${geschlossen.version}:${an.toLowerCase()}` })),
      ],
    }));
  }
}

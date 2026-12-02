/**
 * lib/news/praesentationen.ts
 * Kurze Präsentationen („Slides“) für den NEWS-Bereich und das Release-Popup.
 * Reine Daten, keine Logik außer Nachschlagen. Ein Changelog-Eintrag verweist über `praesentation` auf die id.
 * Bilder liegen unter public/news/.
 */

export type FolienPunkt = { label?: string; titel: string; text: string };

export type Folie =
  | { art: "titel"; eyebrow: string; titel: string; lead: string; fuss?: string }
  | { art: "karten" | "zeilen" | "schritte"; eyebrow: string; titel: string; punkte: FolienPunkt[]; fuss?: string }
  | {
      art: "bild";
      eyebrow: string;
      titel: string;
      punkte: FolienPunkt[];
      status?: boolean;
      bild: { src: string; alt: string; hinweis?: string };
    };

export type Praesentation = { id: string; titel: string; stand: string; folien: Folie[] };

export const PRAESENTATIONEN: Praesentation[] = [
  {
    id: "abnahme-update-2026-12",
    titel: "Abnahmeprotokoll – was ist neu",
    stand: "02.12.2026",
    folien: [
      {
        art: "titel",
        eyebrow: "Schlutte · Modul Abnahme",
        titel: "Abnahmeprotokoll – was ist neu",
        lead: "Kurz-Onboarding: alle Updates vom 02.12. auf einen Blick. Von Version 1.9.0 bis 1.11.3.",
        fuss: "Stand 02.12.2026 · Grabner Design",
      },
      {
        art: "karten",
        eyebrow: "Überblick",
        titel: "Drei Bereiche haben sich geändert",
        punkte: [
          { label: "01 · Baustelle", titel: "Begehung", text: "Neue kompakte Raum-Seite: eine Zeile je Position. Schneller prüfen, weniger scrollen, bessere iPad-Bedienung." },
          { label: "02 · Nach der Prüfung", titel: "Abschluss und Mängel", text: "Mängel vor der Unterschrift sehen, Mängelliste intern/extern, 2. Abnahme, Nachtragsliste mit Stunden." },
          { label: "03 · Büro", titel: "Ablage", text: "Dateiübersicht je Kommission, ZIP-Gesamtpaket, klarere Knöpfe. Dazu ein wichtiger Sync-Fix." },
        ],
      },
      {
        art: "bild",
        eyebrow: "Begehung · neue Raum-Seite",
        titel: "Eine Zeile pro Position",
        status: true,
        punkte: [
          { titel: "Kamera", text: "direkt in der Zeile – grün, wenn ein Foto da ist" },
          { titel: "Vier Status-Symbole:", text: "i. O. · Mangel · fehlt · nicht prüfbar" },
          { titel: "⋯-Menü", text: "für Bearbeiten, Prüfpunkt hinzufügen, Verschieben, Löschen" },
          { titel: "Fußleiste:", text: "„Rest i. O.“ (mit Rückgängig) und „Nächster offener Punkt →“" },
          { titel: "Raumleiste", text: "nach Etage und Raum gegliedert" },
          { titel: "Ohne Scrollen:", text: "fünf Positionen passen auf den Bildschirm" },
        ],
        bild: {
          src: "/news/abnahme-raumseite.png",
          alt: "Neue Raum-Seite der Begehung im Hochformat, Raum Küche mit vier Positionen",
          hinweis: "Testdaten, Stand 1.11.1 – Auswahl-Kästchen und Menge sind inzwischen entfallen",
        },
      },
      {
        art: "schritte",
        eyebrow: "So läuft es jetzt",
        titel: "Vom Anlegen bis zur Unterschrift",
        fuss: "Sync läuft automatisch, sobald Internet da ist",
        punkte: [
          { titel: "Anlegen", text: "Nur Kunde und Kommission – manuell oder aus Profacto-PDF. Vorlagen gibt es nicht mehr." },
          { titel: "Laden", text: "„Begehung starten / anpassen“ auf der Protokollseite. Danach läuft alles auch offline." },
          { titel: "Aufbauen", text: "Räume, Positionen und Prüfpunkte vor Ort. Prüfpunkte per Tipp aus Vorschlägen." },
          { titel: "Prüfen", text: "Status setzen, Fotos, Mängel. „Nächster offener Punkt“ führt durch." },
          { titel: "Abschließen", text: "Mängel prüfen, zwei Unterschriften: Kunde und Hauptmitarbeiter." },
        ],
      },
      {
        art: "zeilen",
        eyebrow: "Begehung · Bedienung auf dem iPad",
        titel: "Kleine Dinge, die vor Ort helfen",
        punkte: [
          { titel: "Mangel erfassen", text: "Das Mangel-Fenster sitzt bei offener Tastatur genau in der oberen Bildschirmhälfte. Eingabe stabil, Autokorrektur aus." },
          { titel: "Kamera", text: "Eigene Kameraansicht mit „Abbrechen“ und „Fertig“ – mehrere Fotos nacheinander." },
          { titel: "Offene Punkte", text: "Zähler „offen“ antippen öffnet die Liste aller offenen Punkte, direkt abhakbar." },
          { titel: "Kundenwünsche", text: "Eigener Reiter für Zusatzwünsche des Kunden – keine Mängel, eigener Abschnitt im PDF." },
          { titel: "Weniger Ballast", text: "Keine Menge/Einheit, keine Einzelauswahl von Positionen. Mängel lassen sich mit Rückfrage löschen." },
        ],
      },
      {
        art: "karten",
        eyebrow: "Abschluss",
        titel: "Erst Mängel sehen, dann unterschreiben",
        punkte: [
          { label: "Vor der Unterschrift", titel: "Karte „Mängel und offene Punkte“", text: "Alle Mängel und „fehlt“-Einträge nach Raum, mit Fotos. Tipp springt zur Position. Was noch fehlt, steht oben auf der Seite." },
          { label: "Formular", titel: "Weniger tippen", text: "Kunde vorbelegt, Haken „Pflegeanleitung übergeben“, mehrere E-Mail-Empfänger, Kunden-E-Mail aus der Kommission." },
          { label: "Unterschriften", titel: "Genau zwei", text: "Kunde / Abnehmer und durchführender Hauptmitarbeiter. Beide Pflicht." },
          { label: "PDF", titel: "Zwei Fassungen", text: "Internes PDF in voller Qualität. Für die Mail eine komprimierte Fassung unter 10 MB." },
        ],
      },
      {
        art: "karten",
        eyebrow: "Nach der Abnahme",
        titel: "Mängel abarbeiten und abrechnen",
        punkte: [
          { label: "Mängelliste", titel: "Wer ist zuständig?", text: "Jeder Mangel ist automatisch „intern“. Extern per Auswahl mit Gewerk oder Firma (Elektriker, Maler …). Nach Verantwortlichen gruppiert und abhakbar." },
          { label: "2. Abnahme", titel: "Nur die offenen Punkte", text: "Aus der Mängelliste entsteht eine 2. Abnahme, die nur noch diese Punkte enthält." },
          { label: "Nachtragsliste", titel: "Stunden erfassen", text: "Kundenwünsche mit Mitarbeitern, Arbeitsstunden und Erledigt-Haken. Als PDF bei der Kommission – nur intern, zur Abrechnung." },
        ],
      },
      {
        art: "zeilen",
        eyebrow: "Büro · Ablage",
        titel: "Alles zu einer Kommission an einem Ort",
        punkte: [
          { titel: "Dateiübersicht", text: "Je Kommission zugeklappt „Dateien (n · MB)“: aktuelle Fassung, ältere Fassungen gesammelt, Mail-PDF, Profacto-Original, Nachtragslisten, Fotos als Summe." },
          { titel: "Gesamtpaket als ZIP", text: "Alle PDFs und Fotos einer Kommission in einem Download. Danach dürfen Büro/Admin die Originalbilder löschen – PDFs, 1600-px-Fotos und Online-Link bleiben." },
          { titel: "Klarere Knöpfe", text: "„abgeschlossen“ öffnet das Protokoll, „offene Mängel“ die Mängelliste. Ein Knopf „Neues Protokoll“." },
          { titel: "Aktualisieren", text: "Lädt nur die Protokolldaten neu, Filter und Eingaben bleiben. Läuft auch automatisch beim Zurückkehren." },
        ],
      },
      {
        art: "karten",
        eyebrow: "Unter der Haube",
        titel: "Stabiler und schneller",
        punkte: [
          { label: "Sync-Fehler behoben", titel: "Keine verlorenen Fotos mehr", text: "Brach ein Sync ab, fehlten Fotos und Unterschriften auf dem Server. Der Sync trägt sie jetzt beim nächsten Mal nach." },
          { label: "Klare Meldungen", titel: "App neu laden", text: "„PDF zu groß für den Server – Büro informieren“ statt „Sync-Fehler“. Hängt etwas: „App neu laden“ in der Begehungsliste – lokale Protokolle bleiben." },
          { label: "Tempo", titel: "Server in Stockholm", text: "Die Server-Funktionen laufen jetzt direkt neben der Datenbank statt in den USA. Ladeanzeige beim Navigieren." },
        ],
      },
      {
        art: "zeilen",
        eyebrow: "Noch offen",
        titel: "Was noch nicht live ist",
        punkte: [
          { titel: "Mailversand an Kunden", text: "Noch nicht automatisch. PDF und Online-Link funktionieren: Link auf der Protokollseite kopieren und selbst schicken." },
          { titel: "Reparatur alter Fotos", text: "Fehlende Foto-Einträge bei einem älteren Protokoll werden nach Freigabe nachgetragen." },
          { titel: "Fragen und Feedback", text: "Über den Brief-Knopf oben rechts direkt an Eddy." },
        ],
      },
    ],
  },
];

export function findePraesentation(id: string | undefined | null): Praesentation | null {
  if (!id) return null;
  return PRAESENTATIONEN.find((p) => p.id === id) ?? null;
}

/**
 * lib/onboarding/schlutte.ts
 * Kapitel 3 – „Die Schlutte“: Grundlagen für alle und je freigeschalteter App 1–3 Folien.
 * Texte abgeleitet aus den `hint`-Texten in lib/apps.ts und der Doku (docs/ABNAHME.md, URLAUB.md,
 * AUSLAGEN-SETUP.md, VISITENKARTEN.md, ZUGAENGE.md). Bilder unter public/onboarding/ (Beispieldaten).
 *
 * Neue App: einen Eintrag in APP_FOLIEN ergänzen – keine neue Route nötig.
 */

import type { AppKey } from "../apps.ts";
import type { AbschlussFolie, OnboardingFolie } from "./typen.ts";

export const GRUNDLAGEN_FOLIEN: OnboardingFolie[] = [
  {
    art: "titel",
    eyebrow: "Die Schlutte",
    titel: "Ein Login für alles",
    lead: "Die Schlutte ist unsere interne Plattform: ein Login, eine Rechteverwaltung, alle Apps – am PC, am Tablet und am Handy.",
  },
  {
    art: "zeilen",
    eyebrow: "Die Schlutte · Grundlagen",
    titel: "Anmelden",
    punkte: [
      { titel: "Anmelden", text: "Deinen Namen aus der Liste wählen oder deine E-Mail-Adresse eingeben, dazu dein Passwort." },
      { titel: "Passwort vergessen?", text: "Auf der Anmeldeseite antippen – du bekommst einen Link per E-Mail und legst ein neues Passwort fest." },
      { titel: "Passwort ändern", text: "Jederzeit unter „Mein Konto“." },
      { titel: "Ein Passwort", text: "Es gilt für alle Apps der Schlutte." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Die Schlutte · Grundlagen",
    titel: "Startseite und Navigation",
    punkte: [
      { titel: "Kacheln", text: "Auf der Startseite siehst du je App eine Kachel – gruppiert nach Werkstatt und Lager, Büro und Personal, Planung und Tools. Du siehst nur die Apps, die für dich freigeschaltet sind." },
      { titel: "App-Wechsler", text: "Über „Apps“ oben links springst du von jeder Seite direkt in eine andere App." },
      { titel: "Zur Startseite", text: "Das Logo oben links führt immer zurück." },
      { titel: "Kalender", text: "Das Kalender-Symbol oben zeigt Kalenderwochen und Feiertage." },
      { titel: "Freischaltung fehlt?", text: "Die Apps schaltet das Büro für dich frei." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Die Schlutte · Grundlagen",
    titel: "Konto, News und Feedback",
    punkte: [
      { titel: "Mein Konto", text: "Tipp oben rechts auf deine Initialen: Konto, Passwort, „Onboarding & Regeln“ zum erneuten Ansehen." },
      { titel: "News", text: "Das News-Symbol oben zeigt, was in der Schlutte neu ist. Nach größeren Updates erscheint einmal ein Hinweis." },
      { titel: "Feedback", text: "Fehler gefunden oder eine Idee? Über den Brief-Knopf oben rechts direkt an die Entwicklung." },
    ],
  },
  {
    art: "schritte",
    eyebrow: "Die Schlutte · Grundlagen",
    titel: "Schlutte aufs Handy",
    fuss: "Anleitung mit QR-Code: Adresse /app oder Avatar-Menü → „Als App“",
    punkte: [
      { titel: "iPhone", text: "In Safari öffnen → Teilen → „Zum Home-Bildschirm“ → „Hinzufügen“." },
      { titel: "Android", text: "In Chrome öffnen → ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“." },
      { titel: "Anmelden", text: "Beim ersten Start einmal anmelden – danach startet die App auf der Startseite." },
    ],
  },
];

/** Je App 1–3 Folien. Nur live-Apps; angezeigt werden nur die freigeschalteten. */
export const APP_FOLIEN: Partial<Record<AppKey, OnboardingFolie[]>> = {
  werkstatt: [
    {
      art: "zeilen",
      eyebrow: "App · Werkstatt",
      titel: "Werkstatt",
      punkte: [
        { titel: "Kommissionen", text: "Kommissionen suchen und anlegen, zuletzt bearbeitete sofort im Blick." },
        { titel: "Palettenlabel und Laufzettel", text: "Für eine Kommission erstellen, drucken und im Archiv wiederfinden." },
        { titel: "Archiv", text: "Alle gedruckten Dokumente je Kommission." },
      ],
    },
  ],
  abnahme: [
    {
      art: "schritte",
      eyebrow: "App · Abnahme",
      titel: "Abnahmeprotokoll",
      fuss: "Die Begehung läuft auch ohne Internet – Abgleich automatisch, sobald wieder Netz da ist",
      punkte: [
        { titel: "Anlegen", text: "Neues Protokoll aus dem Profacto-PDF oder manuell, mit Kunde und Kommission." },
        { titel: "Laden", text: "„Begehung“ auf dem Tablet: das Protokoll wird auf dem Gerät gespeichert." },
        { titel: "Prüfen", text: "Je Raum und Position: i. O., Mangel, fehlt oder nicht prüfbar – mit Fotos und Bemerkung." },
        { titel: "Abschließen", text: "Zwei Unterschriften: Kunde und durchführender Hauptmitarbeiter. Das PDF entsteht auf dem Gerät." },
      ],
    },
    {
      art: "zeilen",
      eyebrow: "App · Abnahme",
      titel: "Nach der Abnahme",
      punkte: [
        { titel: "Ablage", text: "Alle Protokolle mit Suche und Filter, PDF und Online-Link." },
        { titel: "Mängelliste", text: "Offene Mängel nach Zuständigkeit (intern oder extern) abhaken." },
        { titel: "2. Abnahme", text: "Ein neues Protokoll nur mit den offenen Punkten." },
      ],
    },
  ],
  warenbestand: [
    {
      art: "zeilen",
      eyebrow: "App · Warenbestand",
      titel: "Warenbestand",
      punkte: [{ titel: "Kommissionslager", text: "Mobiles Kommissionslager. Wird in die Schlutte übernommen." }],
    },
  ],
  bestellliste: [
    {
      art: "zeilen",
      eyebrow: "App · Bestellliste",
      titel: "Bestellliste",
      punkte: [
        { titel: "Erfassen", text: "Material, Beschläge und Verbrauch eintragen – auch schnell vom Handy." },
        { titel: "Sammelbestellung", text: "Die offene Liste wird gesammelt bestellt; „Wird bestellt“ und Archiv zeigen den Stand." },
      ],
    },
  ],
  personal: [
    {
      art: "zeilen",
      eyebrow: "App · Vorlagen",
      titel: "Vorlagen",
      punkte: [{ titel: "Büro und Verwaltung", text: "Vorlagen für Büro und Verwaltung, z. B. die Auftragsoberfläche (Muster)." }],
    },
  ],
  auslagen: [
    {
      art: "schritte",
      eyebrow: "App · Auslagen",
      titel: "Auslagen und Belege",
      fuss: "Originalbelege aufbewahren",
      punkte: [
        { titel: "Profil", text: "Einmal deine Daten mit IBAN hinterlegen." },
        { titel: "Beleg fotografieren", text: "Zahlungsweg prüfen, „privat“ oder „Firma bezahlt“ wählen, speichern." },
        { titel: "Antrag", text: "Privat bezahlte Belege in einem Antrag sammeln, PDF erzeugen und verschicken." },
        { titel: "Versendet", text: "Den Antrag danach als versendet markieren – dann landet er im Büro im Eingang." },
      ],
    },
  ],
  urlaub: [
    {
      art: "zeilen",
      eyebrow: "App · Urlaub",
      titel: "Urlaub und Abwesenheit",
      punkte: [
        { titel: "Resturlaub", text: "Groß auf der Übersicht, dazu dein Konto mit genommen, geplant und beantragt." },
        { titel: "Beantragen", text: "Zeitraum wählen, die Arbeitstage werden live berechnet (Feiertage und Betriebsferien zählen nicht)." },
        { titel: "Status", text: "Unter „Meine Anträge“: beantragt, genehmigt oder abgelehnt. Offene Anträge kannst du zurückziehen." },
        { titel: "Kalender", text: "Jahreskalender mit dir oder dem ganzen Team." },
      ],
    },
  ],
  visitenkarten: [
    {
      art: "zeilen",
      eyebrow: "App · Visitenkarten",
      titel: "Digitale Visitenkarten",
      punkte: [
        { titel: "Je Brand", text: "Kontaktseite, vCard, QR-Code und Statistik." },
        { titel: "Eigene Karte", text: "Wer eine aktive Karte hat, findet sie oben im Kopfbereich als großen QR-Code." },
      ],
    },
  ],
  gerda: [
    {
      art: "zeilen",
      eyebrow: "App · Gerda",
      titel: "Gerda",
      punkte: [{ titel: "Aufgaben und Kennzahlen", text: "Aufgaben und Auswertungen, Kennzahlen erfassen und exportieren." }],
    },
  ],
  pandacad: [
    {
      art: "zeilen",
      eyebrow: "App · PandaCAD",
      titel: "PandaCAD",
      punkte: [{ titel: "Einrichten", text: "Palette CAD installieren und einrichten – Schritt für Schritt mit Downloads." }],
    },
  ],
};

export const ABSCHLUSS_FOLIE: AbschlussFolie = {
  art: "abschluss",
  eyebrow: "Geschafft",
  titel: "Los geht's",
  lead: "Alles kannst du jederzeit wieder ansehen: oben rechts auf deine Initialen → „Onboarding & Regeln“.",
  button: "Zur Startseite",
};

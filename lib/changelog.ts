/**
 * lib/changelog.ts
 * Statisch gepflegter Changelog für die Update-Info auf der Feedback-Seite.
 * Neue Einträge oben einfügen (neueste zuerst).
 */

/** Mailpunkt mit Bereich: die Update-Mail gruppiert die Punkte unter Überschriften (z. B. „Abnahme“). Ohne Bereich: „Allgemein“. */
export type MailPunkt = { bereich: string; text: string };

export type ChangelogEntry = {
  version: string;
  date: string; // "TT.MM.JJJJ"
  /** Technische Notizen (Entwickler, CEO/Admin). Mitarbeiter sehen sie nicht – dafür gibt es `news`. */
  changes: string[];
  /**
   * Pflicht: Was Mitarbeiter in NEWS (Kopfzeile) und auf „Was ist neu“ lesen. Nur, was für die tägliche Arbeit zählt:
   * neue Funktionen, geänderte Abläufe, spürbare Verbesserungen. Kein Feintuning (Animationen, Sekunden, Farben, Abstände,
   * Knopfgrößen), keine Technik (Migration, Server, Cache …), nichts, was nur CEO/Admin betrifft oder noch nicht für alle
   * freigeschaltet ist. Je Punkt ein kurzer Satz, max. 3 Punkte, „Bereich: …“ davor, wenn es eine App betrifft.
   * `[]` = Version erscheint nicht in NEWS (und setzt dort keinen roten Punkt).
   */
  news: string[];
  /**
   * Optional: Punkte für die Update-Mail an alle Mitarbeiter (/admin/updates). Je Punkt ein Satz, was neu ist, plus warum
   * (Nutzen für die Arbeit), ohne Technikbegriffe (Sync, Migration, Server, Cache, Version …). Max. 3–5 Punkte, Wichtiges zuerst.
   * `[]` = bewusst kein Mailpunkt (nur Büro/Admin/Technik). Fehlt das Feld, nimmt die Mail die `highlights`, sonst gilt die
   * Version als „ohne Mailtext“. Regel: Jeder neue Eintrag mit Wirkung für Mitarbeiter bekommt `mail`-Punkte.
   */
  mail?: (string | MailPunkt)[];
  /** Optional: Inhalt des Release-Popups „Was ist neu“. Ohne highlights erscheint kein Popup. */
  highlights?: { title: string; text: string }[];
  /** Titel und Einleitung des Popups. */
  popupTitle?: string;
  popupIntro?: string;
  /** Zusätzlicher Block nur für CEO/Admin im Popup. */
  adminHighlights?: string;
  /** Optional: id einer Präsentation aus lib/news/praesentationen.ts (Knopf „Präsentation ansehen“ in NEWS und Popup). */
  praesentation?: string;
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.30.1",
    date: "23.12.2026",
    news: [],
    changes: [
      "Wochenplanung: Kachel und App-Wechsler für CEO/Admin geöffnet (`adminVorab` in `lib/apps.ts`), für alle anderen weiter „bald“. Ohne Planungsrolle sehen CEO/Admin in den Einstellungen nur Rollen und Arbeitszeiten.",
    ],
    mail: [],
  },
  {
    version: "1.30.0",
    date: "23.12.2026",
    news: ["Am eigenen Geburtstag startet eine kleine Show – mit „Nochmal ansehen“ läuft sie erneut."],
    changes: [
      "Geburtstagsshow statt einfachem Konfetti (`Geburtstagsshow.tsx`, `geburtstag-partikel.ts`): Seite wird schwarz, Name, dann „Alles“ „Gute“ „zum“ „Geburtstag“ einzeln, Finale mit Feuerwerk. Startet einmal je Öffnen der Webseite, überspringbar per Klick oder Esc. Bei „Bewegung reduzieren“ kein Selbststart und nur ein ruhiges Standbild.",
    ],
    mail: [],
  },
  {
    version: "1.29.0",
    date: "23.12.2026",
    news: ["Wer Geburtstag hat, wird auf der Startseite mit Glückwunsch und Konfetti begrüßt."],
    changes: [
      "Startseite und Werkstatt: Am eigenen Geburtstag steht „Alles Gute zum Geburtstag, Name!“ statt der Tageszeit-Begrüßung, dazu Konfettiregen einmal je Öffnen der Webseite (nicht bei „Bewegung reduzieren“). Abgleich der Geburtstagsliste mit dem Mitarbeiter über Vorname und Rufname (`lib/geburtstag.ts`).",
    ],
    mail: [{ bereich: "Startseite", text: "An deinem Geburtstag begrüßt dich die Startseite mit einem Glückwunsch und Konfetti – damit der Tag nicht untergeht." }],
  },
  {
    version: "1.28.1",
    date: "23.12.2026",
    news: [],
    changes: [
      "App „Projekte“ aus dem Register entfernt: Sie war der Platzhalter für die Wochenplanung. Alte Freischaltungen für „Projekte“ haben keine Wirkung und gelten nicht für die Wochenplanung.",
    ],
    mail: [],
  },
  {
    version: "1.28.0",
    date: "23.12.2026",
    news: [],
    changes: [
      "Wochenplanung, Schritt 1 (Grundlage, noch nicht freigegeben): App „Wochenplanung“ im Register (`live: false`), Tabellen `plan_*` mit RLS, Planungsrollen, Arbeitszeiten, Kostenstellen, Arbeitsgänge, Maschinen und Fahrzeuge, Qualifikationen. Einstellungen unter /wochenplanung/einstellungen. Migration `20261223_wochenplanung_grundlage.sql`.",
      "Kommissionen, Dokumente, Drucke und Bestellliste sind auch in der Datenbank an die App-Freischaltung gebunden. Migration `20261223_kommissionen_rls.sql`.",
      "Werkstatt: Freischaltung wird zentral im Layout geprüft.",
      "Beispieldaten entfernt (`mocks/data.ts`). Ist die Datenbank nicht erreichbar, erscheint eine Fehlermeldung mit „Erneut versuchen“. Ohne gespeichertes Versand-Palettenlabel gibt es keinen Druck mit erfundenen Werten mehr. Gesperrte Änderungen werden gemeldet statt als gespeichert bestätigt.",
      "Zugriffsregeln prüfen: `node scripts/rls-test.mjs` (Wegwerf-Datenbank in Docker).",
    ],
    mail: [],
  },
  {
    version: "1.27.2",
    date: "18.12.2026",
    news: [
      "Abnahme: Auf dem Protokoll steht nur noch ein Datum – das beim Abschluss eingetragene gilt auch unter den Unterschriften.",
    ],
    changes: [
      "Abnahmeprotokoll: ein Datum je Protokoll. Unter den Unterschriften (PDF und Online-Link) steht das Abschlussdatum bzw. das beim Abschluss eingetragene Abnahme-Datum statt des Unterschriftszeitpunkts (`unterschriftDatum`). Der echte Zeitpunkt bleibt gespeichert. Die Zeitfelder je Unterschrift auf der Abschluss-Seite (1.26.3) entfallen. Gilt auch für „PDF neu erzeugen“ mit geändertem Datum (1.27.1) und für bestehende Protokolle, sobald ihr PDF neu erzeugt wird; vorhandene PDFs bleiben unverändert.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Beim Abschließen trägst du das Datum nur noch einmal ein – es steht dann überall auf dem Protokoll, auch unter den Unterschriften, und kann nicht mehr auseinanderlaufen." },
    ],
  },
  {
    version: "1.27.1",
    date: "18.12.2026",
    news: [],
    changes: [
      "Abnahmeprotokoll, Bereich „Online-Link und PDF“ (CEO/Admin): Datumsfeld „Datum auf dem PDF“ neben „PDF (neu) erzeugen“, vorbelegt mit dem Abschlussdatum. Ein geändertes Datum steht im neuen PDF (Kopf und „Ort, Datum“) und wird Abschlussdatum des Protokolls (Listen, Online-Link, Dateiname); die Uhrzeit bleibt, Datum der Unterschriften bleibt. Rückfrage nennt altes und neues Datum, im Verlauf „PDF neu erzeugt · Datum geändert“. Keine Zukunftsdaten (serverseitig geprüft).",
    ],
    mail: [],
  },
  {
    version: "1.27.0",
    date: "18.12.2026",
    news: [
      "Abnahme: Die Mängelliste lässt sich mit einem Knopf in die Gerda übertragen – je Punkt eine Teilaufgabe; „behoben“ hakt sie dort ab.",
    ],
    changes: [
      "Abnahme → Gerda: „In Gerda übertragen“ auf der Mängelliste und der Protokollseite (nur abgeschlossene Protokolle). Vorschau mit Person, Anzahl, Punkten und ausgelassenen Punkten (extern / bereits behoben). Hauptaufgabe „Mängel Abnahme TT.MM.JJJJ – Titel“ mit Projekt und Link zur Mängelliste, je Punkt eine Teilaufgabe „Raum – Titel“ (Art + Bemerkung, Frist, Reihenfolge der Mängelliste), alles beim durchführenden Mitarbeiter. Später neue Punkte: „x neue Punkte zu Gerda hinzufügen“ an dieselbe Hauptaufgabe; kein Doppelanlegen (eine Transaktion, Sperre je Protokoll, eindeutig je Punkt).",
      "Abgleich nur Abnahme → Gerda: „behoben“ hakt die Teilaufgabe ab, Zurücknehmen öffnet sie wieder; die Hauptaufgabe ist erledigt, wenn alle übertragenen Teilaufgaben erledigt sind. In Gerda gelöschte Aufgaben werden still übersprungen. Ein Haken in Gerda ändert die Mängelliste nicht.",
      "Mitarbeiterverwaltung: Feld „Gerda-Person“ (Vorschlag per Vorname, gilt erst mit „Zuordnen“; eine Gerda-Person je Mitarbeiter, folgt Umbenennungen in Gerda).",
      "Wochen-Mail: offene Aufgaben je Person, Überfälliges oben, nach Kunde/Kommission, Teilaufgaben unter der Hauptaufgabe, Knopf „Gerda öffnen“. Konto: An/Aus, Wochentage, volle Stunde, nächster Versand. Ohne offene Aufgaben keine Mail.",
      "Admin → Gerda-Mails: Historie (Filter Mitarbeiter/Status, Inhalt als Vorschau, „Erneut senden“), Einstellungen aller Mitarbeiter mit Gerda-Person und „Jetzt senden“; Hinweis auf der Startseite bei Fehlern im letzten Lauf. Stündlicher Lauf über /api/gerda/wochenmail (CRON_SECRET); der automatische Auslöser ist noch nicht eingeschaltet – NEWS und Update-Mail zur Wochen-Mail kommen mit dem Einschalten.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Die Mängelliste lässt sich mit einem Knopf in die Gerda übertragen – jeder offene Punkt wird eine Teilaufgabe beim durchführenden Mitarbeiter, so geht nichts verloren." },
      { bereich: "Abnahme", text: "„Behoben“ in der Mängelliste hakt die Teilaufgabe in der Gerda automatisch ab – doppelt abhaken ist nicht nötig." },
    ],
  },
  {
    version: "1.26.3",
    date: "17.12.2026",
    news: [
      "Abnahme: Beim Unterschreiben steht der Name aus den Kopfdaten schon im Feld – auch im PDF unter der Unterschriftslinie.",
      "Abnahme: Datum anpassbar – Datum der Abnahme, Zeitpunkt der Unterschriften, „behoben am“ in der Mängelliste und „anerkannt, den“ im Regiebericht.",
    ],
    changes: [
      "Abnahmeprotokoll: Vorschlag für die Kunden-Unterschrift ist „Kunde / Abnehmer“ aus den Kopfdaten (nicht mehr ein früherer Unterzeichner). Ohne Unterschrift zeigen Abschluss-Seite und PDF den Namen trotzdem („Sascha Muster · fehlt“), ebenso beim Mitarbeiter.",
      "Regiebericht: Vorschlag ist der Auftraggeber-Name aus dem Kopf, auch wenn vorher jemand anderes unterschrieben hat; im PDF steht er unter der Linie auch ohne Unterschrift.",
      "Abschluss: „Datum / Uhrzeit der Abnahme“ ist bis zum Abschluss änderbar und wird beim Abschließen zum Abschluss-Zeitpunkt (gilt für PDF, Mail, Listen, Dateinamen). Zeitpunkt der beiden Unterschriften lässt sich neben dem Bild ändern.",
      "Mängelliste: „Behoben am“ im Dialog wählbar (Standard heute, nicht in der Zukunft) und bei behobenen Punkten in der aufgeklappten Zeile änderbar.",
      "Regiebericht: „anerkannt, den“ ist bis zum Abschluss ein Datumsfeld.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Beim Unterschreiben steht der Name aus den Kopfdaten schon im Feld und im PDF unter der Linie – das spart Tipparbeit und der Kunde ist immer richtig benannt." },
      { bereich: "Abnahme", text: "Das Datum lässt sich jetzt anpassen: Datum der Abnahme, Unterschriften, „behoben am“ und „anerkannt, den“ – praktisch, wenn ein Protokoll erst später erfasst wird." },
    ],
  },
  {
    version: "1.26.2",
    date: "17.12.2026",
    news: [],
    changes: [
      "NEWS und „Was ist neu“ zeigen nur noch Mitarbeiter-relevante Punkte (neues Feld news, rückwirkend für alle Versionen); Versionen ohne news erscheinen dort nicht und setzen keinen roten Punkt. CEO/Admin sehen auf „Was ist neu“ zusätzlich alle Versionen und die technischen Details aufklappbar.",
    ],
    // Nur Darstellung der News; kein neuer Inhalt für Mitarbeiter.
    mail: [],
  },
  {
    version: "1.26.1",
    date: "17.12.2026",
    news: ["Abnahme: Fotos lassen sich jetzt auch aus der Galerie oder einem Ordner hinzufügen – bei Mängeln, Positionen und Behebungen."],
    changes: [
      "Abnahme: Fotos lassen sich jetzt auch aus der Galerie oder einem Ordner hinzufügen – im Mangel-Dialog („Aus Ordner wählen“ neben „Foto aufnehmen“), an jeder Position und jedem Prüfpunkt (Ordner-Knopf direkt neben der Kamera) und bei „Als behoben markieren“. Mehrere Fotos auf einmal möglich; sie werden genauso verkleinert, offline gespeichert und hochgeladen wie Kamerafotos.",
      "Abnahme: Lässt sich ein Foto nicht öffnen (z. B. HEIC auf Android, sehr großes Original), erscheint ein klarer Hinweis mit Dateinamen; die übrigen gewählten Fotos werden trotzdem übernommen.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Fotos lassen sich jetzt auch aus der Galerie oder einem Ordner hinzufügen – bei Mängeln, Positionen und Behebungen." },
    ],
  },
  {
    version: "1.26.0",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding: auf der Willkommensseite (Herzlich Willkommen, Name) wählst du Deutsch oder English. Auf Englisch sind alle Folien übersetzt – Intro, Philosophie, Grundregeln, Qualität, alle Bereiche, Bestätigung und die Schlutte-Einführung – samt Knöpfen und Hinweisen. Die Wahl merkt sich das Gerät, auch für „Mein Konto → Onboarding & Regeln“.",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.25.2",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding, Intro: „Grabner Spirit“ kommt schneller – der Schriftzug ist nach gut 4 s scharf statt nach knapp 9 s, das Intro dauert ca. 7 s.",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.25.1",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding, Folien ab Grundregeln: statt kleiner Symbole in der Ecke ein großes, feines Linienmotiv passend zum Thema hinter dem Inhalt (Uhr, Kalender, Lochwand, Konstruktionszeichnung, Zahnräder, Palette, Transporter, Lupe über Furnier …), zeichnet sich langsam und bewegt sich nur leise.",
      "Onboarding, Intro: der Schieber „Beast Mode On“ bleibt genau unter dem Finger und startet ab 98 % sofort, ohne Loslassen.",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.25.0",
    date: "16.12.2026",
    news: [],
    changes: [
      "Verwaltung, Mitarbeiter: unter „Onboarding“ die Themen ab Kapitel 2 je Mitarbeiter festlegen – „Automatisch nach Bereichen und Apps“ (wie bisher, mit Vorschau) oder „Selbst auswählen“ (Häkchen je Thema: Auftragsabwicklung, Konstruktion, Einkauf, Vertrieb, Maschinen, CNC, Bankraum, Oberfläche, Verpackung, Palette, Montage, KFZ-Flotte und die App-Folien). Kapitel 1 bleibt für alle gleich.",
      "Onboarding, Intro: der Nebel zieht langsamer auf und ist nur noch der Aufbau – danach löst er sich ganz auf, das Polarlicht bleibt; Schriftzug und Werte sind frei lesbar (Intro ca. 12 s).",
      "Onboarding, Intro: keine Leiste mehr unten, der Schieber „Beast Mode On“ steht frei und mittig zwischen den Werten und der Unterkante.",
      "Onboarding, Intro: je weiter der Schieber gezogen wird, desto stärker wackelt alles; beim Start taucht man ins Polarlicht ein, statt dass alles in die Ferne verschwindet.",
    ],
    // Nur Verwaltung; das Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.24.1",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding, Intro „Grabner Spirit“: der Schriftzug entsteht jetzt aus Nebelschwaden statt aus Lichtpunkten – Schwaden sinken aus dem Polarlicht, verdichten sich um den Schriftzug, die Schrift wird aus dem wirbelnden Nebel scharf, danach lichtet sich der Nebel.",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.24.0",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding: vor dem Intro der Willkommensbildschirm „Herzlich Willkommen, <Vorname>“ mit dem Knopf „Zu deinem Onboarding“ (auch im Konto bei „Alles am Stück“).",
      "Onboarding: alle Folien von den Grundregeln bis „Die Schlutte“ dunkel und animiert – je Folie ein zum Thema passendes Symbol (Uhr, Kalender, Lupe, Zahnrad, Rakete …), Zeilen mit Messing-Linie und Nummer, Schritte nacheinander, Do's und Don'ts von links und rechts, Abschluss mit Polarlicht.",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.23.1",
    date: "16.12.2026",
    news: [],
    changes: [
      "Onboarding, Intro „Grabner Spirit“: Schriftzug baut sich feiner aus tausenden Lichtpunkten des Polarlichts auf und wird erst danach scharf.",
      "Onboarding, Intro: statt „Weiter“ der Schieber „Beast Mode On“ – danach rumpelt alles wie vor einem Raketenstart und fliegt in die Tiefe.",
      "Onboarding, Philosophie: die vier Folien sind dunkel, oben ein Zeitstrahl über die vier Punkte (antippbar), je Folie ein eigenes animiertes Motiv (Raum, Leiterbahnen mit Chip 4.0, Team-Kreis, Jahresringe).",
    ],
    // Onboarding ist noch nicht für alle freigeschaltet – keine Mail.
    mail: [],
  },
  {
    version: "1.23.0",
    date: "15.12.2026",
    news: [],
    changes: [
      "Onboarding: Pflicht-Durchlauf (Intro „Grabner Spirit“, Firma und Philosophie, Grundregeln, Regeln der eigenen Bereiche, Bestätigung, Einführung in die Schlutte) für Mitarbeiter mit Häkchen „Onboarding freigeschaltet“; bis zum Abschluss ist die Schlutte für sie gesperrt. Ohne Häkchen ändert sich nichts. CEO/Admin sehen es immer, ohne Pflicht.",
      "Onboarding: Konto „Onboarding & Regeln“ (auch im Avatar-Menü) – alle Kapitel jederzeit wieder ansehen, eigene Bestätigungen mit Datum, Neuerungen der Regeln.",
      "Verwaltung, Mitarbeiter: Häkchen „Onboarding freigeschaltet“ und Bereiche (Büro, Vertrieb, Werkstatt, Montage) im Formular; in der Liste „Onboarding offen“, „Onboarding TT.MM.JJJJ“, „Neuerung offen“ und „Bereich fehlt“.",
      "Regeländerungen: Hinweis „Neuerungen in den Regeln“ mit „Gesehen“ (Vorrang vor „Was ist neu“).",
    ],
    // Vorerst nur für CEO/Admin und freigeschaltete Tester – keine Mail an alle. Mailpunkte, sobald es für alle freigeschaltet wird.
    mail: [],
  },
  {
    version: "1.22.1",
    date: "15.12.2026",
    news: [],
    changes: ["Visitenkarten: alte Spalte für eigene Wallpaper-Hintergründe entfernt (seit 1.22.0 über die Hintergrund-Bibliothek)."],
    // Reine Technik; für Mitarbeiter ändert sich nichts.
    mail: [],
  },
  {
    version: "1.22.0",
    date: "15.12.2026",
    news: [
      "Visitenkarte: Das Wallpaper mit deinem QR-Code gibt es im neuen Lack-Design – getrennt für iPhone und Android, damit nichts abgeschnitten wird.",
    ],
    changes: [
      "Visitenkarten: QR-Wallpaper im Entwurf B2.3 „Lack vollflächig“ – Lacktextur randlos, Logo, Position, Name, freistehender QR-Code und Kurzadresse (ohne URL), Schrift höllental PP Neue Montreal Book.",
      "Visitenkarten: Finish je höllental-Karte (Dust, Sand, Earth, Chocolate, Plant, Ocean, Shadow; Standard Shadow) als Farbfelder mit Namen; Schrift-, QR- und Logofarbe fest aus finishes.json.",
      "Visitenkarten: Hintergrund-Bibliothek – nur CEO/Admin laden Bilder hoch, jede Karte jedes Brands kann sie wählen; Schrift, Logo und Code stellt die App automatisch auf den besten Kontrast (fast schwarz oder weiß).",
      "Visitenkarten: Wallpaper für iPhone (1290 × 2796) und Android (1440 × 3200), im Admin und im Fenster „Visitenkarte“; die helle Scanner-Variante entfällt.",
    ],
    mail: [
      { bereich: "Visitenkarte", text: "Das Wallpaper mit deinem QR-Code gibt es jetzt im neuen Lack-Design und getrennt für iPhone und Android: Im Fenster „Visitenkarte“ lädst du die passende Größe für dein Handy, damit nichts abgeschnitten wird." },
    ],
  },
  {
    version: "1.21.2",
    date: "15.12.2026",
    news: [],
    changes: [
      "Verwaltung, Zugänge: Zeilen nach Gruppen „CEO und Admin“ und „Mitarbeiter“, je Gruppe alphabetisch; Rolle und Zahl der freigeschalteten Apps unter dem Namen; App-Spalten alphabetisch.",
      "Verwaltung, Zugänge: Kopfzeile und Namensspalte bleiben beim Scrollen stehen; deutliche Felder für freigeschaltet, kein Zugang und „immer“ (CEO/Admin), mit Legende.",
    ],
    // Nur CEO/Admin (Verwaltung); für Mitarbeiter ändert sich nichts.
    mail: [],
  },
  {
    version: "1.21.1",
    date: "15.12.2026",
    news: [],
    changes: [
      "Visitenkarten: grabner projects mit Ort Basel (Schweiz) auf Kontaktseite, vCard und Wallpaper; Straße und PLZ folgen.",
      "Visitenkarten: NFC-Karte als eigene Phase wieder eingeblendet – NFC-Adresse kopieren, Reiter „NFC-Karte“ in der Vorschau, NFC-Zahlen in der Statistik.",
      "Visitenkarten: Nebenaktionen (Kopieren, Herunterladen, Hochladen, Filtern) im umrandeten Stil der Schlutte statt grau hinterlegt; auch im Fenster „Visitenkarte“.",
    ],
    // Nur CEO/Admin (Kartenpflege, Statistik); für Mitarbeiter ändert sich nichts.
    mail: [],
  },
  {
    version: "1.21.0",
    date: "14.12.2026",
    news: [
      "Visitenkarte: Wer eine digitale Visitenkarte hat, findet oben neben NEWS den Knopf „Visitenkarte“ – mit großem QR-Code, den dein Gegenüber einfach scannt.",
      "Visitenkarte: Unter „Wallpaper laden“ gibt es ein Sperrbildschirm-Bild mit deinem QR-Code.",
      "Auf schmalen Handys liegt „Feedback“ im Menü hinter deinem Kürzel oben rechts.",
    ],
    // Karten pflegen nur CEO/Admin; Mitarbeiter mit eigener Karte sehen den Button „Visitenkarte“ im Kopfbereich.
    mail: [
      { bereich: "Visitenkarte", text: "Wer eine eigene digitale Visitenkarte hat, findet oben neben „News“ den Button „Visitenkarte“: Er zeigt einen großen QR-Code – das Gegenüber scannt ihn mit der Handykamera und speichert deinen Kontakt mit einem Tipp." },
      { bereich: "Visitenkarte", text: "Wer für mehrere Marken unterwegs ist, wählt oben im Fenster höllental, Grabner Design oder grabner projects; die zuletzt gewählte Karte bleibt eingestellt." },
      { bereich: "Visitenkarte", text: "Unter „Wallpaper laden“ gibt es ein Sperrbildschirm-Bild mit deinem QR-Code – so hast du die Karte auch ohne Schlutte immer dabei." },
      { bereich: "Allgemein", text: "Auf schmalen Handys liegt „Feedback“ jetzt im Menü hinter deinem Kürzel oben rechts, damit die Kopfzeile wieder vollständig aufs Display passt." },
    ],
    changes: [
      "Visitenkarten (neue App, nur CEO/Admin, Kachel unter Büro und Personal): Karteninhaber (Mitarbeiter oder Extern) mit höchstens einer Karte je Brand (höllental, Grabner Design, grabner projects)",
      "Visitenkarten: öffentliche Kontaktseite /k/<slug> ohne Login (noindex), vCard 3.0 mit Foto, QR-Code als SVG/PNG (…?s=qr), NFC-Adresse (…?s=nfc); inaktive Karte → neutrale Seite im Brand mit Status 410",
      "Visitenkarten: Adresse (Slug) wird beim Anlegen festgelegt und bleibt fest; Änderung nur mit Warnung",
      "Visitenkarten: Zählung von Aufrufen und gespeicherten Kontakten ohne Besucherdaten; Statistik je Karte, Inhaber und Brand",
      "Visitenkarten: Einwilligung mit Datum; Externe nur mit Einwilligung aktiv",
      "Visitenkarten: Logos aller drei Marken unten auf jeder Karte; Website, Instagram und LinkedIn je Brand fest hinterlegt",
      "Visitenkarten: QR-Wallpaper fürs Handy (1290 × 2796) als Download und Vorschau, mit heller Variante zum Scanner-Test",
      "Visitenkarte im Kopfbereich (neben News) für alle mit eigener Karte: großer QR-Code zum Vorzeigen, Reiter je Brand, Wallpaper und Link",
    ],
  },
  {
    version: "1.20.0",
    date: "14.12.2026",
    news: [
      "Auftragsoberfläche: Je Kommission gibt es ein Archiv aller Oberflächen-Labels mit Vorschau und Druckhistorie.",
      "Auftragsoberfläche: Mit „Kopieren“ wird ein Label zur Vorlage für ein neues.",
      "Auftragsoberfläche: Mehrere Labels auswählen und zusammen drucken; „Nur speichern“ legt ein Label ohne Druck ab.",
    ],
    mail: [
      { bereich: "Auftragsoberfläche", text: "Zu jeder Kommission gibt es jetzt ein Archiv aller erstellten Oberflächen-Labels mit Vorschau, Datum und Druckhistorie – so findet man frühere Muster sofort wieder." },
      { bereich: "Auftragsoberfläche", text: "Ein Label lässt sich mit „Kopieren“ als Vorlage für ein neues nehmen: Inhalt ist schon ausgefüllt, nur noch anpassen – das Original bleibt unverändert." },
      { bereich: "Auftragsoberfläche", text: "Mehrere Labels können im Archiv ausgewählt und gemeinsam gedruckt werden, je Label mit eigener Anzahl, immer 2 Labels je A4-Blatt – das spart Papier und Druckgänge." },
      { bereich: "Auftragsoberfläche", text: "Mit „Nur speichern“ landet ein Label direkt im Archiv, ohne sofort zu drucken." },
    ],
    changes: [
      "Auftragsoberfläche: Archiv je Kommission unter /personal/oberflaeche/[nr] (Kommissionsauswahl führt jetzt dorthin) – Karten mit Mini-Vorschau, Position, Holzart, Behandlung, Erstellt/Von, Druckhistorie aus document_prints",
      "Auftragsoberfläche: Label kopieren (…/neu?von=<id>) – Inhalt übernommen, Datum leer, Mitarbeiter = angemeldete Person; Original unverändert",
      "Auftragsoberfläche: Sammeldruck /print-personal/oberflaeche/auswahl?l=<id>:<anzahl>,… – Labels fortlaufend 2 je A4 quer (auch über Dokumente hinweg), Anzahl je Auswahl änderbar (1–200), jeder Druck wird protokolliert",
      "Auftragsoberfläche: Knopf „Nur speichern“ im Formular (→ Archiv); Zurück-Links von Formular, Bearbeiten und Druck führen ins Archiv; Kommissionsseite verlinkt „Archiv & Sammeldruck“",
    ],
  },
  {
    version: "1.18.0",
    date: "07.12.2026",
    news: [
      "Abnahme: Der Regiebericht ist zurück – im Menü, in der Begehung und in der Ablage.",
      "Abnahme: Mängel lassen sich direkt in einen Regiebericht übernehmen, die Beschreibung steht dann schon drin.",
      "Abnahme: Behobene Mängel sind in der Mängelliste grün markiert statt durchgestrichen.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Der Regiebericht ist wieder da: im Menü, in der Begehung unter „Neuer Regiebericht“ und in der Ablage – so lassen sich Zusatzarbeiten wieder direkt auf der Baustelle erfassen und vom Kunden unterschreiben." },
      { bereich: "Abnahme", text: "Mängel lassen sich in den Regiebericht übernehmen: in der Mängelliste Punkte mit „für Regiebericht“ auswählen oder im Regiebericht „Aus Mängelliste übernehmen“ tippen – die Beschreibung steht dann schon drin, nur noch Stunden eintragen." },
      { bereich: "Abnahme", text: "Ein Mangel kann nur in einem Regiebericht stehen; in der Mängelliste steht dann „Regie: Datum“ mit Link, damit nichts doppelt abgerechnet wird." },
      { bereich: "Abnahme", text: "Behobene Mängel sind in der Mängelliste jetzt grün hinterlegt statt durchgestrichen – auch im Ausdruck gut lesbar." },
    ],
    changes: [
      "Abnahme: Regiebericht wieder eingeblendet (REGIE_AKTIV = true): Menüpunkt, „Neuer Regiebericht“, Ablage-Filter, Regie-Einträge in „Für Baustelle laden“",
      "Abnahme: Mängelliste – Auswahl „für Regiebericht“ je Punkt und Knopf „Regiebericht aus Auswahl erstellen“ (Kopf vorbelegt, öffnet den Regie-Editor; nur online, nur mit Kommission)",
      "Abnahme: Regie-Editor – „Aus Mängelliste übernehmen“ zeigt alle Mängellisten-Punkte der Kommission (alle abgeschlossenen Protokolle inkl. 2. Abnahme, nach Protokoll und Raum); Zeilen werden hinten angehängt (Text „Raum · Position · Bemerkung“, Datum = behoben, sonst heute)",
      "Abnahme: neue Spalte abnahme_regie_zeilen.behebung_id; ein Mangel steht höchstens in einem Regiebericht (gesperrt mit Verweis, Zeile löschen gibt ihn frei; beim Abgleich zweier Geräte bleibt die Zeile, die doppelte Verknüpfung entfällt mit Hinweis)",
      "Abnahme: behobene Mängel hellgrün mit grünem Rand und Haken statt durchgestrichen, auch im Druck",
    ],
  },
  {
    version: "1.17.0",
    date: "07.12.2026",
    news: [
      "Abnahme: Ein vorbereitetes Protokoll lässt sich einem Kollegen zuweisen – er bekommt eine Mail mit Link, auf Wunsch mit kurzer Notiz.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Ein vorbereitetes Abnahmeprotokoll lässt sich jetzt auf der Protokollseite einem Kollegen zuweisen – er bekommt eine Mail mit Link und kann direkt mit der Prüfung oder Begehung starten." },
      { bereich: "Abnahme", text: "Beim Zuweisen kann eine kurze Notiz mitgeschickt werden, z. B. was noch zu prüfen ist; so ist klar, worauf es ankommt." },
      { bereich: "Abnahme", text: "Auf der Protokollseite steht, wer wann zugewiesen hat und ob die Mail angekommen ist; die Benachrichtigung lässt sich erneut schicken." },
    ],
    changes: [
      "Abnahme: „Mitarbeiter ändern“ heißt jetzt „Zuweisen“ (nur nicht abgeschlossene Protokolle) mit optionaler Notiz (max. 500 Zeichen); der neue Mitarbeiter bekommt eine Mail mit Link auf das Protokoll (Absender MAIL_FROM_UPDATES, Antwort an die Person, die zuweist)",
      "Abnahme: keine Mail bei Selbstzuweisung, ohne hinterlegte E-Mail oder ohne Zugriff auf Abnahme (Hinweis statt Mail, Zuweisung bleibt); fehlt die Mail-Konfiguration oder scheitert der Versand, bleibt die Zuweisung gespeichert und die Meldung sagt es",
      "Abnahme: Protokollseite zeigt „zugewiesen von … am …“ und den Status der letzten Benachrichtigung, Knopf „Benachrichtigung erneut senden“; neue Tabelle abnahme_zuweisungen",
      "Abnahme: Abgleich – eine ältere Kopie auf einem Gerät setzt eine Zuweisung aus dem Büro nicht mehr still zurück (ohne gemeinsamen Stand ist der Server-Mitarbeiter vorausgewählt, Sync ohne Versionsangabe führt zum Abgleich, fehlender Mitarbeiter im Gerätestand übernimmt den vom Server)",
    ],
  },
  {
    version: "1.16.0",
    date: "07.12.2026",
    news: [
      "Abnahme: Auftragsbestätigungen aus Profacto lassen sich direkt einlesen – Räume und Positionen werden übernommen.",
      "Abnahme: Positionen lassen sich als „Kulanz“ kennzeichnen; der Kunde sieht das im Protokoll.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Auftragsbestätigungen aus Profacto lassen sich jetzt direkt einlesen – Räume, Positionen und Kulanz werden automatisch übernommen, das spart das Abtippen." },
      { bereich: "Abnahme", text: "Positionen lassen sich als „Kulanz“ kennzeichnen, im Büro und auf der Baustelle; Protokoll und Online-Link zeigen dem Kunden, was auf Kulanz ausgeführt wurde." },
    ],
    changes: [
      "Abnahme: Import erkennt neben der „Einfachen Positionsliste“ jetzt auch die Profacto-Auftragsbestätigung (Projekt-Nr., Projekt, Kunde, Ort, Ansprechpartner, Räume mit Etage, Positionen mit Menge/Einheit und Langtext)",
      "Abnahme: Preise und Summen der Auftragsbestätigung werden nicht übernommen; AB-Nr., -Datum und Sachbearbeiter erscheinen nur als Info im Import",
      "Abnahme: neues Positionsmerkmal „Kulanz“ – Schalter im Import, im Editor und im Positions-Dialog der Begehung; Label an der Position, im PDF „· Kulanz“ und Zeile „Auf Kulanz ausgeführt: Pos. …“ in der Gesamtübersicht, ebenso im Online-Protokoll",
      "Abnahme: Kulanz wird beim Abgleich, bei der 2. Abnahme und beim Nachtrag mitgenommen; bestehende Protokolle bleiben unverändert",
    ],
  },
  {
    version: "1.15.2",
    date: "07.12.2026",
    news: [
      "Die Schlutte ist jetzt unter intern.grabner.design erreichbar; alte Links funktionieren weiter.",
    ],
    mail: [],
    changes: [
      "Domain: Standard-Basis für Online-Links, QR-Codes und Mail-Links ist jetzt https://intern.grabner.design (vorher https://schlutte.vercel.app); maßgeblich bleibt NEXT_PUBLIC_PUBLIC_BASE_URL in Vercel",
      "Domain: schlutte.vercel.app bleibt erreichbar, damit bereits verschickte Protokoll-Links und QR-Codes weiter funktionieren",
    ],
  },
  {
    version: "1.15.1",
    date: "04.12.2026",
    news: [
      "Abnahme: Der Kamera-Auslöser reagiert sofort – mehrere Fotos gehen schnell hintereinander.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Beim Fotografieren in der Abnahme reagiert der Auslöser jetzt sofort, du kannst also mehrere Fotos schnell hintereinander machen, ohne zu warten." },
    ],
    changes: [
      "Abnahme/Kamera: Auslöser hält nur das Bild fest (Blitz und Zähler sofort); JPEG-Umwandlung und die drei Varianten (Original, PDF, Vorschau) laufen im Hintergrund in einem Worker, nacheinander, max. 3 offene Aufnahmen",
      "Abnahme/Kamera: Varianten werden schon bei der Aufnahme erzeugt und nach „Fertig“ wiederverwendet (kein zweites Dekodieren/Verkleinern); „Fertig“ zeigt „Speichert …“, solange Aufnahmen offen sind",
      "Abnahme/Kamera: ohne Worker/OffscreenCanvas wie bisher im Hauptthread; Hinweis, falls ein Foto nicht gespeichert werden konnte",
    ],
  },
  {
    version: "1.15.0",
    date: "04.12.2026",
    news: [
      "Bestellliste: „Bestellung bei Noah aufgeben“ schickt die Liste per Mail an Noah; sie steht danach unter „Wird bestellt“.",
      "Bestellliste: Sobald Noah bestellt oder storniert, bekommst du eine Mail mit deinen Artikeln.",
    ],
    mail: [
      { bereich: "Bestellliste", text: "Mit „Bestellung bei Noah aufgeben“ geht die ganze Liste per Mail an Noah und steht danach rechts unter „Wird bestellt“, so sieht jeder, was gerade unterwegs ist." },
      { bereich: "Bestellliste", text: "Sobald Noah bestellt oder storniert, bekommst du eine Mail mit deinen Artikeln und seiner Bemerkung, du musst also nicht mehr nachfragen." },
    ],
    changes: [
      "Bestellliste: Knopf „Bestellung bei Noah aufgeben“ (statt „Bestellung wurde aufgegeben (NOAH)“) legt die Liste unter „Wird bestellt“ ab und mailt alle Positionen mit Link an noah.schreiber@grabner.design",
      "Bestellliste: Noah (und CEO/Admin) markiert „Wird bestellt“-Einträge als „Bestellt“ oder „Storniert“, optional mit Bemerkung; jeder Mitarbeiter mit Positionen darin bekommt eine Mail mit seinen Artikeln und der Bemerkung",
      "Bestellliste: Archiv zeigt Status (bestellt/storniert), wer abgeschlossen hat und die Bemerkung; Migration 20261204_order_batches_status.sql (status, done_at, done_by_initials, remark; alte Stapel = bestellt)",
    ],
  },
  {
    version: "1.14.3",
    date: "04.12.2026",
    news: [
      "Abnahme: Unter Begehung stehen die Protokolle auf deinem Gerät als Kacheln mit großer Kommissionsnummer.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Unter Begehung erscheinen die Protokolle auf deinem Gerät jetzt als Kacheln mit großer Kommissionsnummer, so findest du das richtige Protokoll auf dem Tablet schneller." },
      { bereich: "Abnahme", text: "Alle Knöpfe in der Abnahme sind jetzt gleich groß und damit auf der Baustelle leichter zu treffen." },
    ],
    changes: [
      "Abnahme/Ablage: Filtern-Knopf rechtsbündig in der letzten Spalte unter „Alle Status“, so breit wie das Feld; „Zurücksetzen“ darunter",
      "Abnahme/Begehung: „Auf diesem Gerät“ zeigt die Protokolle als Kacheln (Typ, Kommission, Kunde, Status, Knöpfe untereinander)",
      "Abnahme: einheitliche Knopfgröße im ganzen Modul (48 px Höhe, gleiche Schrift; -sm/-lg und Einzel-Overrides angeglichen)",
    ],
  },
  {
    version: "1.14.2",
    date: "03.12.2026",
    news: [
      "Abnahme: Beim Ändern von Raumname und Etage springt der Cursor nicht mehr ins falsche Feld.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Beim Ändern von Raumname und Etage in der Übersicht bleibt der Cursor jetzt in der Etage, statt beim ersten Buchstaben ins Raumfeld zu springen; der Raum ordnet sich erst nach „Fertig“ in seine Etage ein." },
      "Die Schlutte zeigt im Browser-Tab jetzt das Grabner-Zeichen, so findet man sie zwischen vielen Tabs schneller.",
    ],
    changes: [
      "Abnahme/Begehung: Beim Bearbeiten von Name/Etage in der Übersicht bleibt der Raum bis „Fertig“ in seiner bisherigen Etagen-Gruppe. Vorher wanderte er beim ersten Buchstaben in eine andere Gruppe, die Box wurde neu aufgebaut und der Fokus sprang ins Raumname-Feld",
      "Favicon: Grabner-„G“ (public/favicon.svg, app/favicon.ico) statt des Next.js-Standard-Icons",
    ],
  },
  {
    version: "1.14.1",
    date: "03.12.2026",
    news: [],
    mail: [],
    changes: [
      "Update-Mails gegliedert: Die Punkte stehen nach Bereich unter Überschriften (z. B. „Abnahme“, „Allgemein“ zuletzt). Im Textfeld steht eine Überschrift als „# Abnahme“ und bleibt frei bearbeitbar; sie erscheint genau so in der Mail und im Verlauf",
      "Update-Mails: Im Bestätigungsdialog lassen sich die Empfänger zusätzlich zur Einzelauswahl mit „Alle auswählen“/„Alle abwählen“ auf einmal an- und abwählen",
      "Mailpunkte im Changelog ab 1.11.1 mit Bereich nachgetragen",
    ],
  },
  {
    version: "1.14.0",
    date: "03.12.2026",
    news: [],
    mail: [],
    changes: [
      "Admin: neue Seite „Update-Mails“ – CEO/Admin verschicken die Neuigkeiten der letzten Versionen als kurze Mail an alle Mitarbeiter (Vorschau, Testmail, Bestätigung mit Empfängerliste, Verlauf, „Erneut senden an Fehlgeschlagene“). Kein automatischer Versand",
      "Changelog: Einträge können eigene, verständliche Mailpunkte haben; für die Versionen ab 1.11.0 nachgetragen",
    ],
  },
  {
    version: "1.13.0",
    date: "03.12.2026",
    news: [
      "Abnahme: Kundenwünsche heißen jetzt Nachträge und bekommen eine feste Nummer (NT1, NT2 …).",
      "Abnahme: Zu jedem Nachtrag lassen sich mehrere Fotos machen; der Kunde sieht sie im Protokoll, Stunden und interne Notizen nicht.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Kundenwünsche heißen jetzt Nachträge und bekommen eine feste Nummer (NT1, NT2 …). So reden Büro und Baustelle immer über denselben Nachtrag." },
      { bereich: "Abnahme", text: "Zu jedem Nachtrag lassen sich mehrere Fotos machen. Das Büro sieht dann genau, was der Kunde zusätzlich möchte." },
      { bereich: "Abnahme", text: "Der Kunde sieht die Nachträge mit Nummer und Fotos in seinem Protokoll. Stunden und interne Notizen bleiben intern." },
    ],
    changes: [
      "Abnahme: Kundenwünsche heißen jetzt „Nachträge“ und bekommen eine feste Nummer je Kommission (NT1, NT2 …). Die Nummer bleibt auch nach dem Löschen anderer Nachträge und in der 2. Abnahme gleich; offline ist sie vorläufig, bis das Gerät synchronisiert",
      "Abnahme Nachträge: mehrere Fotos je Nachtrag, per Kamera oder Dateiauswahl",
      "PDF und Online-Protokoll: neuer Abschnitt „Nachträge“ mit Nummer, Beschreibung, Raum/Position und Fotos – ohne Stunden, Mitarbeiter oder andere interne Angaben",
      "Abnahme-Mail: neuer, kurzer Text als Beleg der gemeinsamen Abnahme, Betreff „Ihr Abnahmeprotokoll – Projekt, Datum“; „Antworten“ geht an den durchführenden Mitarbeiter",
    ],
    popupTitle: "Nachträge mit Nummer",
    popupIntro: "Kundenwünsche bei der Abnahme sind jetzt Nachträge mit fester Nummer.",
    highlights: [
      { title: "NT-Nummer", text: "Jeder Nachtrag bekommt NT1, NT2 … je Kommission. Offline steht „vorläufig“ daneben, bis das Gerät synchronisiert hat." },
      { title: "Mehrere Fotos", text: "Fotos per Kamera oder aus den Dateien, beliebig viele je Nachtrag." },
      { title: "Für den Kunden", text: "PDF und Online-Link zeigen die Nachträge mit Nummer, Beschreibung und Fotos. Stunden und interne Angaben bleiben in der Nachtragsliste." },
    ],
  },
  {
    version: "1.12.1",
    date: "03.12.2026",
    news: [
      "Dauert etwas länger, etwa Fotos hochladen oder ein PDF erstellen, zeigt unten eine Anzeige, wie weit es ist.",
    ],
    mail: [
      { bereich: "Allgemein", text: "Wenn etwas länger dauert, etwa Fotos hochladen oder ein PDF erstellen, zeigt unten eine Anzeige, wie weit es ist. So ist klar, dass noch gearbeitet wird und nichts hängt." },
    ],
    changes: [
      "Fortschrittsanzeige in allen Apps: Alles, was dauert, zeigt unten eine Karte mit Prozent und aktuellem Schritt (z. B. „Bild 7 von 12 eingefügt“), oben läuft ein dünner Balken mit – auch beim Seitenwechsel",
      "Abnahme: PDF erzeugen, PDF-Vorschau, Protokoll/Regiebericht abschließen, „PDF neu erzeugen“, Nachtragsliste, ZIP-Paket, Synchronisieren, „Für Baustelle laden“, Foto-Uploads und Senden melden echten Fortschritt",
      "Auslagen: Antrags-PDF, Belegmappe, PDF je Zahlungsmittel, Beleg-Upload, Abrechnung auslesen und Downloads im Posteingang mit Prozentanzeige",
      "Speichern, Löschen und Senden in allen Bereichen zeigen, dass im Hintergrund gearbeitet wird",
    ],
  },
  {
    version: "1.12.0",
    date: "03.12.2026",
    news: [
      "Abnahme: Fotos direkt am Prüfpunkt machen, mehrere Mängel je Prüfpunkt eintragen und Positionen kopieren.",
      "Abnahme: „Behoben“ in der Mängelliste geht nur mit Foto danach und dem Namen, wer es behoben hat.",
      "Abnahme: Beim Abschluss werden Teilnehmer und „Grabnerordner übergeben“ eingetragen; sind Punkte offen, wird es eine Teilabnahme.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Fotos lassen sich jetzt direkt am Prüfpunkt machen. So ist klar, welches Foto zu welchem Mangel gehört." },
      { bereich: "Abnahme", text: "Mängelliste: „Behoben“ geht nur noch mit einem Foto danach und dem Namen, wer es behoben hat. So ist die Behebung später belegt." },
      { bereich: "Abnahme", text: "An einem Prüfpunkt lassen sich mehrere Mängel eintragen, und eine Position lässt sich kopieren. Das spart Tipparbeit bei gleichen Möbeln." },
      { bereich: "Abnahme", text: "Abschluss: Teilnehmer, weitere Mitarbeiter und „Grabnerordner übergeben“ werden mit eingetragen. Sind noch Punkte offen, wird es eine Teilabnahme." },
    ],
    changes: [
      "Abnahme Begehung: Positionsnummer und -name im Raum stehen linksbündig, gleich groß und auf einer Höhe",
      "Abnahme Begehung: Fotos direkt an einem Prüfpunkt, mehrere Mängel je Prüfpunkt, Position duplizieren, häufige Prüfpunkte als Vorschläge (Optik, Funktion, LED-Beleuchtung zuerst)",
      "Abnahme Abschluss: Teilnehmer mit Rolle und E-Mail, Kunde vorbefüllt, weitere Mitarbeiter, Grabnerordner übergeben, Teilabnahme oder Abnahme; vor dem Abschluss steht die Empfängerliste (optional Kopie an info@)",
      "PDF und Online-Protokoll: Titel „Teilabnahme“, Rollen, weitere Mitarbeiter, Grabnerordner, Prüfpunkt-Fotos unter ihrem Prüfpunkt",
      "Mängelliste: Text bricht um, Vorher-/Nachher-Fotos als Miniaturen, Zeile aufklappbar mit allen Fotos groß; Druck mit Fotos je Zeile",
      "Mängelliste: „behoben“ nur mit Nachher-Foto und „Behoben von“; Zurücknehmen mit Rückfrage. Speichern-Knopf unten rechts zeigt, ob alles gespeichert ist, und wiederholt fehlgeschlagene Änderungen",
      "Protokollseite (CEO/Admin): „PDF neu erzeugen“ erstellt interne und Mail-Fassung neu; die bisherigen PDFs bleiben unter „Ältere Fassungen“",
    ],
  },
  {
    version: "1.11.6",
    date: "03.12.2026",
    news: [
      "Oben rechts gibt es einen Kalender mit Kalenderwochen und Feiertagen für Deutschland und die Schweiz.",
      "Abnahme: Der Regiebericht ist vorerst ausgeblendet; bestehende bleiben in der Ablage.",
    ],
    mail: [
      { bereich: "Allgemein", text: "Oben rechts gibt es jetzt einen Kalender mit Kalenderwochen und Feiertagen für Deutschland und die Schweiz. Praktisch, um Montagetermine zu planen." },
      { bereich: "Abnahme", text: "Der Regiebericht ist vorerst ausgeblendet. Bestehende Regieberichte bleiben in der Ablage." },
    ],
    changes: [
      "Kalender oben rechts im Header (alle Apps): Monatsansicht mit Kalenderwochen, Feiertage Deutschland (Bundesland wählbar, Standard Baden-Württemberg) und Schweiz (Bundesfeiertag und Kantone wählbar), auch offline",
      "Mitarbeiterverwaltung: Vorname und Nachname als getrennte Pflichtfelder; Hinweis „Nachname fehlt“ bzw. „E-Mail fehlt“ bei aktiven Mitarbeitern",
      "Abnahme: Regiebericht vorerst ausgeblendet (Menü, Begehung, Ablage-Filter). Bestehende Regieberichte bleiben über die Ablage erreichbar",
    ],
  },
  {
    version: "1.11.5",
    date: "02.12.2026",
    news: [
      "Abnahme: Im PDF steht jeder Mangel nur noch einmal mit seinen Fotos – kürzer und übersichtlicher.",
      "Abnahme: PDFs öffnen in einer eigenen Ansicht mit Schließen-Knopf, so kommst du auf dem iPad immer zurück.",
      "Abnahme: Selbst angelegte Positionen heißen einheitlich N1, N2, N3 …",
    ],
    mail: [
      { bereich: "Abnahme", text: "Abnahme-PDF: Jeder Mangel steht nur noch einmal mit seinen Fotos drin. Das Protokoll wird dadurch kürzer und übersichtlicher." },
      { bereich: "Abnahme", text: "PDFs öffnen in einer eigenen Ansicht mit Schließen-Knopf. Auf dem iPad kommt man so immer zurück in die Schlutte." },
      { bereich: "Abnahme", text: "Selbst angelegte Positionen heißen einheitlich N1, N2, N3. So gibt es keine doppelten Nummern." },
    ],
    changes: [
      "Abnahme-PDF: Jeder Mangel erscheint nur noch einmal mit Fotos (beim Raum). Die separate „Mängelliste mit Fotos“ am Ende entfällt; vorne bleibt die Kurzliste „Offene Mängel“ mit dem Link zu den Fotos in voller Auflösung",
      "Abnahme-PDF: Die Kurzliste zeigt die Etage vor dem Raum (z. B. „UG · Flur“), beim Mangel im Raumteil steht jetzt auch „Verantwortlich“",
      "Abnahme: Selbst angelegte Positionen heißen im Struktur-Editor und auf der Baustelle einheitlich N1, N2, N3 … und werden nach dem Löschen nicht doppelt vergeben. Bestehende Protokolle werden nicht umnummeriert",
      "Abnahme: Jedes PDF (Protokoll, Regiebericht, Nachtragsliste, Positionsliste, frühere Fassungen, Dateien) öffnet jetzt in der eigenen PDF-Vorschau mit Schließen und Herunterladen/Teilen, nicht mehr im Browser-Viewer, aus dem man auf dem iPad nicht zurückkam",
    ],
  },
  {
    version: "1.11.4",
    date: "02.12.2026",
    news: [
      "Unter NEWS gibt es eine kurze Präsentation zu allen Neuerungen der Abnahme.",
    ],
    mail: [
      { bereich: "Allgemein", text: "Unter NEWS oben rechts gibt es eine kurze Präsentation zu allen Neuerungen der Abnahme. Gut zum Nachschauen vor der nächsten Abnahme." },
    ],
    changes: [
      "NEWS: Kurz-Präsentation „Abnahmeprotokoll – was ist neu“ mit allen Abnahme-Updates vom 02.12. (10 Folien, Wischen oder Pfeile). Zu öffnen über NEWS oben rechts und einmalig im „Was ist neu“-Fenster",
    ],
    popupTitle: "Abnahmeprotokoll – was ist neu",
    popupIntro: "Die Abnahme hat viele Updates bekommen. Die wichtigsten Punkte als kurze Präsentation:",
    highlights: [
      { title: "Begehung", text: "Kompakte Raum-Seite: eine Zeile je Position, Kamera und vier Status-Symbole direkt in der Zeile." },
      { title: "Abschluss", text: "Mängel vor der Unterschrift sehen, genau zwei Unterschriften, Mail-PDF unter 10 MB." },
      { title: "Nach der Abnahme", text: "Mängelliste intern/extern, 2. Abnahme, Nachtragsliste mit Stunden." },
      { title: "Ablage", text: "Dateiübersicht je Kommission und Gesamtpaket als ZIP." },
    ],
    praesentation: "abnahme-update-2026-12",
  },
  {
    version: "1.11.3",
    date: "03.12.2026",
    news: [
      "Abnahme: Die Kamera bleibt für mehrere Fotos offen, bis du „Fertig“ tippst.",
      "Abnahme: Das Mangel-Fenster bleibt über der iPad-Tastatur sichtbar.",
      "Abnahme: Räume sind nach Etage geordnet; Menge und Einheit fallen bei den Positionen weg.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Beim Fotografieren gibt es „Abbrechen“ und „Fertig“, mehrere Fotos gehen nacheinander. Die Kamera muss nicht für jedes Foto neu geöffnet werden." },
      { bereich: "Abnahme", text: "Das Mangel-Fenster bleibt über der iPad-Tastatur sichtbar. Beim Schreiben ist immer zu sehen, was man tippt." },
      { bereich: "Abnahme", text: "Die Räume sind nach Etage geordnet. Der richtige Raum ist schneller gefunden." },
      { bereich: "Abnahme", text: "Menge und Einheit fallen bei den Positionen weg. Die Liste wird dadurch kürzer." },
    ],
    changes: [
      "Abnahme: Positionen sind nicht mehr einzeln auswählbar, Menge und Einheit entfallen in Eingabe, Protokoll, Online-Link und PDF",
      "Abnahme: Mangel-Fenster füllt bei eingeblendeter iPad-Tastatur genau die obere Bildschirmhälfte, das Bemerkungsfeld wächst mit",
      "Abnahme: Eigene Kameraansicht mit „Abbrechen“ und „Fertig“ während der Aufnahme (mehrere Fotos nacheinander)",
      "Abnahme: Raumleiste in der Begehung nach Etage und Raum gegliedert statt horizontal; mehr Abstand unter der Übersicht; der Ein-/Ausblenden-Knopf der Seitenleiste verdeckt das Logo nicht mehr",
    ],
  },
  {
    version: "1.11.2",
    date: "03.12.2026",
    news: [
      "Abnahme: Der Knopf auf der Protokollseite heißt jetzt „Begehung starten / anpassen“.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Der Knopf auf der Protokollseite heißt jetzt „Begehung starten / anpassen“. So ist klar, wo es zur Begehung geht." },
    ],
    changes: [
      "Abnahme: Auf der Protokollseite heißt der Knopf jetzt „Begehung starten / anpassen“ (statt „Bearbeiten (Räume, Positionen, Prüfung)“). Er öffnet wie bisher die Begehung mit der neuen kompakten Raum-Ansicht, auch für Protokolle ohne Kommission",
    ],
  },
  {
    version: "1.11.1",
    date: "03.12.2026",
    news: [
      "Abnahme: In der Begehung steht jede Position in einer Zeile mit Kamera und Status-Knöpfen.",
      "Abnahme: „Rest i. O.“ und „Nächster offener Punkt“ führen unten durch den Raum.",
    ],
    mail: [
      { bereich: "Abnahme", text: "Begehung: Je Position eine Zeile mit Kamera und Status-Knöpfen. Fünf Positionen passen auf den Bildschirm, ohne zu scrollen." },
      { bereich: "Abnahme", text: "Begehung: Unten führen „Rest i. O.“ und „Nächster offener Punkt“ durch den Raum. So bleibt kein Punkt liegen." },
    ],
    changes: [
      "Begehung: Die Raum-Seite ist jetzt eine kompakte Liste – eine Zeile je Position mit Kamera, vier Status-Symbolen und ⋯-Menü. Fünf Positionen passen im Hochformat ohne Scrollen auf den Bildschirm",
      "Begehung: Fußleiste mit „Rest i. O. (n)“ und „Nächster offener Punkt →“, bei Mehrfachauswahl mit den Sammel-Aktionen. „+ Prüfpunkt“ steckt im ⋯-Menü der Position",
      "Begehung: Kopf mit Kunde groß, Sync-Status als Punkt, Reiter als Text mit Unterstrich. Rein optisch, Daten und Abgleich unverändert",
    ],
  },
  {
    version: "1.11.0",
    date: "03.12.2026",
    news: [],
    mail: [],
    changes: [
      "Abnahme/Ablage: Gesamtpaket je Kommission als ZIP herunterladen (alle PDFs, Fotos und Originalbilder, nach Abnahme geordnet). Wer wann heruntergeladen hat, steht unter der Kommission",
      "Abnahme/Ablage: Nach dem ZIP lassen sich die Originalbilder löschen (nur Büro/Admin, nur bei abgeschlossenen Abnahmen, mit Rückfrage und Protokoll). Fotos in 1600 px, PDFs und der Online-Link für den Kunden bleiben erhalten. Einmalig die Migration 20261204_abnahme_archiv.sql ausführen",
    ],
  },
  {
    version: "1.10.4",
    date: "03.12.2026",
    news: [
      "Abnahme: In der Ablage öffnet „abgeschlossen“ das Protokoll und die Zahl offener Mängel die Mängelliste.",
      "Abnahme: Prüfpunkte per Tipp aus häufigen Vorschlägen wählen.",
      "Abnahme: Mängel sind automatisch „intern“; für andere Gewerke (Elektriker, Maler …) auf „extern“ stellen.",
    ],
    changes: [
      "Abnahme/Ablage: Status und „offene Mängel“ sind jetzt Knöpfe – „abgeschlossen“ öffnet das Abnahmeprotokoll, die Mängel öffnen die Mängelliste",
      "Abnahme: „Vorlagen“ entfernt (Menü, Seiten, Editor). Ein manuelles Protokoll wird nur mit Kunde und Kommission angelegt; Räume, Positionen und Prüfpunkte entstehen danach in der Begehung",
      "Abnahme/Begehung: Prüfpunkte per Tipp auf häufige Vorschläge (TagCloud), auch beim Anlegen einer Position",
      "Abnahme/Mängelliste: Mängel sind automatisch „intern“; extern per Auswahl mit Textfeld für Gewerk/Firma (Elektriker, Maler …)",
    ],
  },
  {
    version: "1.10.3",
    date: "03.12.2026",
    news: [
      "Abnahme: „Weiter zum nächsten offenen Punkt“ führt durch alle Räume; die Status-Knöpfe sind größer.",
      "Abnahme: Vor den Unterschriften stehen alle Mängel und offenen Punkte auf einen Blick.",
    ],
    changes: [
      "Abnahme/Begehung: schlankere Positionskarten (⋯-Menü statt Werkzeugzeile, „+ Prüfpunkt“ inline, dezenteres ×), Raumseite mit Fortschrittsbalken, eingeklapptem Material und „Alle i. O.“ mit Rückgängig (6 s), Raumkarten mit Balken und Menü",
      "Abnahme/Begehung: Hauptknopf „Weiter zum nächsten offenen Punkt“ (sonst „Zum Abschluss“), Raumname kurz eingeblendet, größere Statusknöpfe (56 px, 4 Spalten bzw. 2×2) und Touch-Ziele (52 px)",
      "Abnahme/Abschluss: Karte „Mängel und offene Punkte“ vor den Unterschriften (nach Raum, mit Fotos, Tipp springt zur Position) und die Abschlussgründe kompakt oben",
      "Abnahme: Menüpunkt „Regiebericht“ öffnet direkt das Formular; „Zur Begehung“ nach dem Anlegen erst, wenn das Protokoll auf dem Gerät offline liegt (sonst „Für Baustelle laden“); Ablage mit einem Knopf „Neues Protokoll“",
      "Nur Darstellung und Navigation: keine Änderung an Datenmodell, Sync, PDFs oder bestehenden Protokollen",
    ],
  },
  {
    version: "1.10.2",
    date: "03.12.2026",
    news: [
      "Abnahme: Ablage und Protokollseite zeigen alle Dateien einer Kommission auf einen Blick.",
    ],
    changes: [
      "Abnahme: Dateiübersicht je Kommission in der Ablage und auf der Protokollseite (zugeklappt, mit Anzahl und Gesamtgröße): aktuelle Fassung je Abnahme, ältere Fassungen gesammelt, Mail-Fassung, Profacto-Original, Regieberichte, Nachtragslisten, Fotos als Summe; Ansehen/Download und Hinweis bei Dateien über 50 MB. Nur Anzeige, kein Löschen. Einmalig die rein lesende Migration 20261203_abnahme_dateigroessen.sql ausführen",
    ],
  },
  {
    version: "1.10.1",
    date: "03.12.2026",
    news: [
      "Abnahme: Bricht die Übertragung ab, gehen bereits hochgeladene Fotos und Unterschriften nicht mehr verloren.",
    ],
    changes: [
      "Abnahme (Sync-Fehler behoben): Bei einem abgebrochenen Sync (z. B. PDF zu groß, Netzabbruch) gingen die Speicherpfade bereits hochgeladener Fotos und Unterschriften verloren, sie fehlten dann auf dem Server. Der Sync trägt fehlende Pfade jetzt beim nächsten Durchlauf nach",
      "Abnahme: verständliche Meldung „PDF zu groß für den Server – Büro informieren“ statt allgemeinem Sync-Fehler; Hinweis im Sync-Status, wenn Fotos/Unterschriften ohne Speicherpfad sind",
    ],
  },
  {
    version: "1.10.0",
    date: "03.12.2026",
    news: [
      "Abnahme: Nach dem Abschluss lassen sich Nachträge mit Mitarbeitern und Stunden erfassen und als PDF ablegen.",
    ],
    changes: [
      "Abnahme: „Nachträge öffnen“ bei der Mängelliste nach Abschluss – Nachträge (Kundenwünsche) der Abnahme mit einem oder mehreren Mitarbeitern und je Mitarbeiter Arbeitsstunden, Erledigt-Haken und Summen (nur intern, zur Abrechnung)",
      "Abnahme: Nachtragsliste als PDF, bei der Kommission abgelegt und dort wieder anwählbar; die Kommissionsseite zeigt jetzt auch die Abnahme-Dokumente",
      "Abnahme: Nachträge lassen sich in eine offene 2. Abnahme übernehmen. Einmalig die Migration 20261203_abnahme_nachtragsliste.sql ausführen",
    ],
  },
  {
    version: "1.9.3",
    date: "03.12.2026",
    news: [
      "Die Schlutte lädt spürbar schneller.",
    ],
    changes: ["Performance: Server-Funktionen laufen jetzt in Stockholm (arn1) direkt bei der Datenbank statt in den USA; Ladeanzeige bei der Navigation in der Abnahme"],
  },
  {
    version: "1.9.2",
    date: "03.12.2026",
    news: [],
    changes: ["Abnahme: PDF-Viewer hat oben rechts einen festen Schließen-Knopf (X), auch wenn die Leiste auf dem iPad umbricht"],
  },
  {
    version: "1.9.1",
    date: "02.12.2026",
    news: [
      "Abnahme: „Aktualisieren“ in der linken Leiste holt die neuesten Protokolle, ohne deine Eingaben zu verlieren.",
    ],
    changes: [
      "Abnahme: Knopf „Aktualisieren“ in der linken Navigation lädt nur die Protokolle und Regieberichte neu (Filter, Suche und Scrollposition bleiben; ungespeicherte Eingaben werden nie überschrieben). Läuft auch automatisch beim Zurückkehren in die App, höchstens einmal pro Minute",
      "Abnahme: Bei Darstellungsfehlern erscheint statt einer weißen Seite die Fehlermeldung mit der Option, den Offline-Cache zu leeren",
    ],
  },
  {
    version: "1.9.0",
    date: "02.12.2026",
    news: [
      "Abnahme: Eingaben auf dem iPad laufen stabiler.",
      "Abnahme: Mängel lassen sich löschen; Zusatzwünsche des Kunden erfasst du als „Nachtrag kundenseitig“.",
      "Abnahme: Nach dem Abschluss gibt es eine Mängelliste mit Verantwortlichen, daraus bei Bedarf eine „2. Abnahme“.",
    ],
    changes: [
      "Abnahme (iPad): stabilere Eingabe – Felder werden nicht mehr bei jedem Tastendruck neu gerendert, Speichern entprellt, Autokorrektur aus / Großschreibung an, Dialoge folgen dem sichtbaren Bereich (dvh/visualViewport)",
      "Abnahme-Begehung: Zähler „offen“ ist anklickbar und öffnet die Liste offener Punkte, die direkt abgehakt werden können",
      "Abnahme: Mängel lassen sich mit Rückfrage löschen (verschwinden überall, Zähler aus den Daten)",
      "Abnahme: „Nachtrag kundenseitig“ – mehrere Zusatzwünsche mit Beschreibung, optional Raum/Position/Foto; keine Mängel, eigener PDF-Abschnitt",
      "Abnahme-Abschluss: Kunde vorbelegt, Haken „Pflegeanleitung übergeben“, mehrere E-Mail-Empfänger (Chips), Kunden-E-Mail aus der Kommission vorbelegt",
      "Abnahme: Mängelliste nach Abschluss (Mangel / fehlt / nicht prüfbar) mit Verantwortlich intern/extern, nach Verantwortlichen gruppiert und abhakbar; daraus eine „2. Abnahme“ nur mit diesen Punkten",
      "Abnahme: Mailversand mit eigener komprimierter PDF-Fassung (Fotos max. 1600 px, ca. 70 % JPEG, Ziel unter 10 MB); internes PDF und OnePager bleiben unkomprimiert. Einmalig die Migration 20261201_abnahme_190.sql ausführen",
    ],
  },
  {
    version: "1.8.0",
    date: "30.11.2026",
    news: [
      "Abnahme: Neuer Status „fehlt“ für fehlende Teile.",
      "Abnahme: PDFs lassen sich direkt in der App ansehen, auch ohne Internet.",
      "Abnahme: Die Übersicht ist nach Etagen gegliedert; am Schluss gibt es nur noch zwei Unterschriften.",
    ],
    changes: [
      "Abnahme-Begehung: Nach „Position hinzufügen“ springt die Ansicht nicht mehr in einen anderen Raum (Wisch-Erkennung korrigiert, Räume werden über ihre ID angesprungen)",
      "Abnahme-Begehung: Übersicht und Raum-Navigation sind nach Etagen gegliedert, mit Fortschritt je Etage",
      "Abnahme: neuer Status „fehlt“ (rote Karte, im PDF und im Online-Protokoll rot markiert, zählt als geprüft, im Nachtrag als erledigt wählbar). Einmalig die Migration 20261130_abnahme_status_fehlt.sql ausführen",
      "Abnahme: PDF-Vorschau direkt in der App und im Online-Link (Zoom, Seitenzähler, Download), ohne externen PDF-Viewer und auch offline",
      "Abnahme: Dunkelmodus überarbeitet (Felder, Platzhalter, Dialoge, Unterschriftsfeld, Online-Seite); der Licht-Schalter wirkt jetzt auch bei dunklem System",
      "Abnahme: nur noch zwei Unterschriften am Schluss (Kunde / Abnehmer und Hauptmitarbeiter); Raum- und Mangel-Unterschriften entfallen",
    ],
  },
  {
    version: "1.7.0",
    date: "27.11.2026",
    news: [
      "Abnahme: Jedes abgeschlossene Protokoll hat einen Online-Link für den Kunden mit allen Fotos in voller Auflösung – als QR-Code auf dem PDF.",
    ],
    changes: [
      "Abnahme: Online-Protokoll für Kunden. Jedes abgeschlossene Protokoll hat einen eigenen Link (/p/…) mit allen Mängeln, Räumen, Fotos und Unterschriften, ohne Anmeldung; Fotos lassen sich im Vollbild zoomen und durchblättern",
      "Abnahme-PDF: QR-Code und Link zum Online-Protokoll auf Seite 1, Hinweis „Fotos in voller Auflösung“ bei den Mängeln (entsteht auch offline)",
      "Neue Fotos bleiben in Originalauflösung erhalten (Anzeige und PDF weiter 1600 px, Vorschau 600 px); die Originale laden nach dem Sync im Hintergrund hoch, mit Speicherwarnung auf dem Tablet",
      "Protokollseite (CEO/Admin): Online-Link kopieren, QR anzeigen, deaktivieren, neuen Link erzeugen und „PDF mit Foto-Link neu erzeugen“ (altes PDF bleibt als früheres PDF erhalten)",
      "Mail: HTML-Layout im Grabner-Design-Branding mit Button zum Online-Protokoll; Testschutz MAIL_REDIRECT_TO; fehlgeschlagene automatische Versände (nicht konfiguriert) werden nie automatisch nachgeholt. Hinweis: Mails werden noch nicht automatisch an Kunden gesendet (Resend noch nicht eingerichtet)",
    ],
  },
  {
    version: "1.6.2",
    date: "27.11.2026",
    news: [
      "Abnahme: Positionen in der Begehung bearbeiten, löschen und umsortieren.",
    ],
    changes: [
      "Abnahme-Begehung: Positionen lassen sich bearbeiten (Nr., Titel, Menge, Einheit, Beschreibung), löschen (auch aus dem Import) und im Raum nach oben/unten sortieren",
    ],
  },
  {
    version: "1.6.1",
    date: "26.11.2026",
    news: [],
    changes: [
      "Behoben: „Öffnen“ in der Begehungs-Liste (und „Zur Liste“ im Protokoll) reagierte nicht, weil die Seite die Adresse nur beim Zurück-Knopf neu las",
    ],
  },
  {
    version: "1.6.0",
    date: "26.11.2026",
    news: [
      "Abnahme: Protokolle und Regieberichte lassen sich auch am PC bearbeiten, Kunde, Projekt und Ort auch nachträglich.",
    ],
    changes: [
      "Ablage: Protokolle und Regieberichte direkt in der Liste löschen (abgeschlossene nur CEO/Admin)",
      "Protokoll- und Regiebericht-Seite: „Bearbeiten“ lädt den Stand auf dieses Gerät und öffnet die Bearbeitung (Räume, Positionen, Prüfung bzw. Zeilen und Zeiten) – auch am PC, ohne Auschecken",
      "„Kopfdaten ändern“ (Kunde, Projekt, Ort, E-Mails, Bemerkung bzw. Auftraggeber, Adresse, Datum …) auf der Protokoll- und Regiebericht-Seite; Tablets gleichen die Änderung beim Sync ab",
    ],
  },
  {
    version: "1.5.1",
    date: "26.11.2026",
    news: [
      "Abnahme: Räume direkt in der Übersicht anlegen, umbenennen und löschen.",
    ],
    changes: [
      "Begehung: Räume lassen sich direkt in der Übersicht hinzufügen, umbenennen (Name, Etage) und löschen",
    ],
  },
  {
    version: "1.5.0",
    date: "26.11.2026",
    news: [
      "Abnahme: Status-Knöpfe mit Symbolen – Haken für i. O., Hammer für Mangel, X für nicht prüfbar.",
      "Abnahme: Auch bei „i. O.“ ein Foto vom Objekt machen; es kommt mit ins PDF.",
    ],
    changes: [
      "Begehung: Statusknöpfe mit Symbolen (Haken = i. O., Hammer = Mangel, X = nicht prüfbar); „Prüfpunkt entfernen“ ist jetzt dezent",
      "Begehung: Räume umbenennen, Etage ändern und löschen („Raum bearbeiten“ im Raum)",
      "Auch bei i. O. wird das Objekt fotografiert: „Foto vom Objekt“ an jeder Position (mehrere möglich), im PDF unter den Prüfpunkten, im Abgleich und im Archiv enthalten",
      "Behoben: die Auswahlkarten unter „Neues Protokoll“ überschrieben das Entfernen-Symbol der Prüfpunkte",
    ],
  },
  {
    version: "1.4.0",
    date: "26.11.2026",
    news: [
      "Abnahme: Auch an Regieberichten können mehrere Geräte gleichzeitig arbeiten.",
    ],
    changes: [
      "Abnahme: Kein Auschecken mehr – auch beim Regiebericht dürfen mehrere Geräte parallel arbeiten; beim Sync gleicht „Abgleichen“ abweichende Stände ab, beide Stände werden archiviert",
      "Regieberichte löschen (auf der Regiebericht-Seite, inkl. Zeilen, Unterschrift, PDF und Versandprotokoll); abgeschlossene nur CEO/Admin",
    ],
  },
  {
    version: "1.3.0",
    date: "26.11.2026",
    news: [
      "Abnahme: Kein Auschecken mehr – mehrere Geräte und das Büro arbeiten am selben Protokoll; Unterschiede gleichst du beim Übertragen ab.",
    ],
    changes: [
      "Abnahme: Kein Auschecken mehr bei Protokollen – mehrere Geräte und das Büro dürfen dasselbe Protokoll bearbeiten",
      "Beim Sync wird der Server-Stand geprüft. Weicht er ab, öffnet „Abgleichen“ eine Liste aller Unterschiede; je Eintrag wählst du Stand dieses Geräts oder Server (hinzufügen, ersetzen, löschen). Beide Stände werden im Protokoll archiviert",
      "Durchführenden Mitarbeiter ändern: im manuellen Editor, im Abschluss der Begehung und auf der Protokollseite",
    ],
  },
  {
    version: "1.2.0",
    date: "25.11.2026",
    news: [
      "Abnahme: Neue Protokolle aus dem Profacto-PDF oder komplett von Hand anlegen, für Kleinaufträge auch ohne Kommission.",
      "Abnahme: „Alles synchronisieren“ holt alle offenen Protokolle aufs Gerät.",
    ],
    changes: [
      "Abnahme: „Neues Protokoll“ mit zwei Wegen – aus Profacto-PDF oder komplett manuell (Kunde und Kommission wählen, Räume, Positionen und Prüfpunkte selbst eingeben)",
      "Kunde und Kommission per Suche wählen, neu anlegen (wird erst beim Speichern angelegt) oder „ohne Kommission“ für Kleinaufträge; Kommission lässt sich nachträglich zuordnen, solange das Protokoll nicht abgeschlossen ist",
      "Protokoll-Vorlagen (CEO/Admin unter Abnahme → Vorlagen): komplette Sets aus Räumen, Positionen und Prüfpunkten, im Editor mit „Aus Vorlage einfügen“ übernehmen; „Als Vorlage speichern“ aus dem Editor",
      "Entwurf im manuellen Editor bleibt auf dem Gerät erhalten, bis das Protokoll angelegt oder verworfen wird",
      "Begehung: Knopf „Alles synchronisieren“ lädt Änderungen hoch und holt alle offenen Protokolle und Regieberichte auf das Gerät",
      "Protokolle ohne Kommission in Ablage (eigener Filter), PDF, Dateiname, Versand und Sync",
    ],
  },
  {
    version: "1.1.2",
    date: "20.11.2026",
    news: [
      "Abnahme: Offene Protokolle lassen sich löschen; die Seitenleiste lässt sich ein- und ausblenden.",
    ],
    changes: [
      "Abnahme: Protokolle löschen (mit Original-PDF, Fotos, Unterschriften und Nachträgen); abgeschlossene Protokolle nur CEO/Admin",
      "Abnahme-Import: „Import verwerfen“, eigene Prüfpunkte je Position, Link zu den Prüfpunkt-Vorlagen",
      "Abnahme: Seitenleiste ein- und ausblendbar",
      "Auf dem Server gelöschte Protokolle werden auf dem Tablet erkannt und lassen sich lokal verwerfen",
    ],
  },
  {
    version: "1.1.1",
    date: "20.11.2026",
    news: [
      "Abnahme: Neues Design für Ablage, Mangel-Erfassung und das Protokoll-PDF.",
    ],
    changes: [
      "Abnahme im Grabner-Design-System: Seitenleiste mit g-Signet und nummerierter Navigation (auf dem Tablet schmal), neue Ablage mit Meta-Kopf, Filterzeile und nummerierten Einträgen",
      "Mangel erfassen: Fotos als Raster mit „Foto aufnehmen“-Kachel und Entfernen-Knopf, Status-Schalter als Segmentgruppe",
      "Abnahmeprotokoll-PDF neu gestaltet: offizielles Grabner-Design-Logo, nummerierte Abschnitte, Mängel mit Fotos direkt an der Position und groß in der Mängelliste, Schlussunterschriften nebeneinander",
      "Regiebericht-PDF mit offiziellem Grabner-Design-Logo",
    ],
  },
  {
    version: "1.1.0",
    date: "20.11.2026",
    news: [
      "Neue App „Abnahme“: Abnahmeprotokoll auf dem Tablet, auch ohne Internet, mit Mängelfotos, Unterschriften und PDF.",
      "Regiebericht digital: Arbeiten und Stunden erfassen, der Kunde unterschreibt auf dem Tablet.",
    ],
    changes: [
      "Neues Modul „Abnahme“ (Werkstatt und Lager): Profacto-Positionsliste importieren, Abnahmeprotokoll nach Räumen, Begehung auf dem Tablet auch ohne Internet (Freigaben, Mängel mit Fotos, Unterschriften), PDF in Deutsch oder Englisch",
      "Ablage mit Suche und Filtern, Download, Versand per E-Mail (Versandprotokoll) und Nachträge zu offenen Mängeln",
      "Regiebericht (Stundenbericht) digital erfassen: Arbeiten, Stunden je Rolle, Kundenunterschrift, PDF",
      "Prüfpunkt-Vorlagen je Möbeltyp im Admin pflegbar",
    ],
  },
  {
    version: "1.0.0",
    date: "18.11.2026",
    news: [
      "Die Schlutte ist unsere gemeinsame Firmen-App: ein Login für Werkstatt, Urlaub, Auslagen, Gerda und mehr.",
      "Neue Startseite mit „Zu erledigen“, Terminen und Geburtstagen.",
      "Fehler oder Wünsche meldest du jederzeit über „Feedback“.",
    ],
    popupTitle: "Willkommen in der Schlutte 1.0",
    popupIntro: "Die Schlutte ist jetzt unsere gemeinsame Firmen-App – alles an einem Ort, mit einem Login.",
    highlights: [
      { title: "Ein Login für alles", text: "Anmeldung über Supabase, Passwort selbst zurücksetzen per E-Mail. Welche Apps du siehst, legt der Admin fest." },
      { title: "Neue Startseite", text: "Apps in drei Gruppen (Werkstatt & Lager, Büro & Personal, Planung & Tools), dazu „Zu erledigen“, Termine und Geburtstage." },
      { title: "Einheitliche Navigation", text: "Logo, App-Wechsler, Breadcrumb und Avatar-Menü oben, darunter die Tabs der App; auf dem Handy als Tab-Leiste unten." },
      { title: "Werkstatt", text: "Kommissionen anlegen, bearbeiten, durchsuchen, archivieren; Palettenlabels (intern und Versand, mehrere pro Kommission) erstellen und drucken." },
      { title: "Druckvorlagen", text: "Neue Vorlage „Auftragsoberfläche (Muster)“: A5-Labels geölt/gebeizt/lackiert, beliebige Anzahl, 2 pro A4-Blatt, Live-Vorschau." },
      { title: "Urlaub (neu)", text: "Urlaub, Überstundenabbau und Sonderurlaub beantragen, auch halbe Tage; Resturlaub und Kalender mit Feiertagen BW, Betriebsferien und Urlaubssperren." },
      { title: "Auslagen", text: "Belege erfassen und als Antrag einreichen." },
      { title: "Gerda und PandaCAD", text: "Gerda läuft jetzt in der Schlutte; PandaCAD-Installation mit Downloads für die Büro-PCs." },
      { title: "Schlutte aufs Handy", text: "Im Avatar-Menü „Als App“ zeigt die passende Anleitung für iPhone, Android oder Computer." },
      { title: "Feedback", text: "Fehler oder Wünsche jederzeit über den Feedback-Button oben melden." },
    ],
    adminHighlights:
      "Mitarbeiter, Zugänge und Feedback-Eingang findest du im Admin-Bereich. Im Urlaub gibt es den Eingang mit Genehmigen/Ablehnen, den Teamkalender mit Konflikten und die Konten. Bei Auslagen gibt es Eingang und Abgleich. Neue rote Punkte zeigen offene Vorgänge.",
    changes: [
      "Zusammenfassung 0.1.0–0.5.0: Login mit Supabase und Rollen, Werkstatt mit Kommissionen und Palettenlabels, Druckvorlage „Auftragsoberfläche (Muster)“, neue Navigation und Startseite, Schlutte als App aufs Handy, Modul „Urlaub“",
      "Admin/CEO: rote Punkte für offene Eingänge (Urlaub, Auslagen, Feedback, Registrierungen)",
      "Auslagen: Anträge können als erledigt markiert werden",
      "Hinweisfenster zu neuen Versionen",
    ],
  },
  {
    version: "0.5.0",
    date: "18.11.2026",
    news: [
      "Neue App „Urlaub“: Urlaub, Überstundenabbau und Sonderurlaub beantragen, auch halbe Tage – mit Resturlaub und Kalender.",
    ],
    changes: [
      "Neues Modul „Urlaub“: Urlaub, Überstundenabbau und Sonderurlaub beantragen, Resturlaub und Kalender mit Feiertagen, Betriebsferien und Urlaubssperren; halbe Tage möglich",
      "Für CEO und Admin: Eingang mit Genehmigen/Ablehnen (Begründung), Teamkalender mit Konfliktanzeige, Urlaubskonten, Einstellungen und Protokoll",
      "Startseite zeigt Resturlaub, offene Anträge und die nächste Abwesenheit; Admin/CEO sehen zusätzlich die Zahl offener Anträge",
    ],
  },
  {
    version: "0.4.0",
    date: "17.11.2026",
    news: [
      "Schlutte aufs Handy: „Als App“ im Menü oben rechts zeigt die Anleitung für dein Gerät.",
      "Auf dem Handy passt jetzt alles aufs Display.",
    ],
    changes: [
      "Schlutte aufs Handy: „Als App“ im Avatar-Menü zeigt je nach Gerät (iPhone Safari, iPhone mit anderem Browser, Android, Computer) die passende Anleitung; auf dem Handy erinnert ein Hinweis einmalig daran",
      "Neue Einrichtungsseite /app ohne Anmeldung und druckbarer Aushang mit QR-Code (Admin → Mitarbeiter)",
      "Eigenes Schlutte-Icon statt Beleg-Icon; die installierte App startet auf der Startseite",
      "Mobil: Werkstatt, Kommissionen, Bestellliste und Gerda laufen nicht mehr über den Bildschirmrand; Eingabefelder zoomen auf dem iPhone nicht mehr",
      "Gerda: Server-Fehler beim Laden der Seite behoben",
    ],
  },
  {
    version: "0.3.0",
    date: "17.11.2026",
    news: [
      "Neue Startseite und einheitliche Navigation in allen Apps, auf dem Handy als Leiste unten.",
    ],
    changes: [
      "Einheitlicher Rahmen für alle Seiten: Logo, App-Wechsler, Breadcrumb, Feedback und Avatar-Menü oben, darunter die Tabs der jeweiligen App; mobil als Tab-Leiste unten",
      "Die Startseite liegt jetzt auf „/“ und zeigt die Apps in drei Gruppen, dazu „Zu erledigen“ sowie Termine und Geburtstage",
      "Die Werkstatt liegt unter /werkstatt (Kommissionen, Archiv, Dokument erstellen); alte Links leiten automatisch weiter",
      "Mitarbeiter, Zugänge und Feedback-Eingang liegen im Admin-Bereich (nur CEO und Admin); das Feedback-Formular bleibt für alle erreichbar",
      "Gerda und Auslagen laufen im gemeinsamen Rahmen; der Feedback-Button unten rechts entfällt, die Warenbestand-Kachel führt zu einem Umzugshinweis",
    ],
  },
  {
    version: "0.2.0",
    date: "17.11.2026",
    news: [
      "Neue Druckvorlage „Auftragsoberfläche (Muster)“: A5-Labels für geölt, gebeizt und lackiert, 2 pro A4-Blatt.",
    ],
    changes: [
      "Neue Druckvorlage „Auftragsoberfläche (Muster)“ (A5-Label: geölt, gebeizt, lackiert)",
      "Anzahl Labels frei wählbar, Druck immer auf A4 quer mit zwei A5-Labels pro Blatt (ungerade Anzahl: letztes Blatt nur links)",
      "Schnittmarken oben und unten in der Blattmitte",
      "Live-Vorschau im Formular; die Vorlage gehört zur neuen App „Druckvorlagen Büro/Personal“ (Kachel 03) und ist in der Kommission auffindbar",
    ],
  },
  {
    version: "0.1.0",
    date: "26.05.2026",
    news: [
      "Kommissionen sowie Palettenlabels (intern und Versand) erstellen, bearbeiten und drucken.",
    ],
    changes: [
      "Supabase Login und Row Level Security aktiv",
      "Kommissionen können erstellt, bearbeitet und durchsucht werden",
      "Palettenlabel intern und Palettenversand-Labels können erstellt, bearbeitet und gedruckt werden",
      "Mehrere Palettenversand-Labels pro Kommission werden unterstützt",
      "Dokumente werden als Einträge in Supabase gespeichert",
      "Begrüßung nach Tageszeit auf dem Dashboard",
      "Mitarbeiterverwaltung unter /mitarbeiter",
      "Feedbackfunktion eingebaut",
    ],
  },
];

/** Versionen mit Mitarbeiter-News (neueste zuerst) – Grundlage für NEWS in der Kopfzeile und „Was ist neu“. */
export const NEWS_EINTRAEGE: ChangelogEntry[] = CHANGELOG.filter((e) => e.news.length > 0);

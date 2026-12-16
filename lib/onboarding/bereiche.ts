/**
 * lib/onboarding/bereiche.ts
 * Kapitel 2 – „Mein Bereich“: Do's und Don'ts je Arbeitsbereich (Leitfaden Kapitel 2–4, 6–12, 14, 15
 * und Palettenleitfaden). Rules = Do's, No-Go's = Don'ts. Texte freigegeben am 15.12.2026
 * (docs/ONBOARDING_FOLIEN.md). Längere Listen verteilt `thema()` auf mehrere Folien (max. 6 je Spalte).
 */

import { BEREICH_KEYS, type Bereich, type DosDontsFolie, type OnboardingFolie } from "./typen.ts";

export const MAX_PUNKTE_JE_SPALTE = 6;

/** Teilt Do's und Don'ts eines Themas in Folien mit höchstens 6 Punkten je Spalte. */
export function thema(
  bereich: string,
  titel: string,
  dos: string[],
  donts: string[],
  untertitel?: string
): DosDontsFolie[] {
  const anzahl = Math.max(1, Math.ceil(Math.max(dos.length, donts.length) / MAX_PUNKTE_JE_SPALTE));
  return Array.from({ length: anzahl }, (_, i) => {
    const von = i * MAX_PUNKTE_JE_SPALTE;
    const folie: DosDontsFolie = {
      art: "dos-donts",
      eyebrow: anzahl > 1 ? `${bereich} · ${i + 1} von ${anzahl}` : bereich,
      titel,
      dos: dos.slice(von, von + MAX_PUNKTE_JE_SPALTE),
      donts: donts.slice(von, von + MAX_PUNKTE_JE_SPALTE),
    };
    if (untertitel && i === 0) folie.untertitel = untertitel;
    return folie;
  });
}

// ─── Büro ─────────────────────────────────────────────────────────────────────

const AUFTRAGSABWICKLUNG = thema(
  "Büro",
  "Auftragsabwicklung",
  [
    "Angebote textlich verfassen; Einzelheiten stichpunktartig mit Maßangaben, z. B. „1 x Hochschrank, 600mm Breite, 1 Gerätenische für Backofen …“",
    "Angebote nach jeder Änderung textlich auf den aktuellen Stand bringen",
    "Zahlungsmodalitäten schon im Angebot angeben",
    "Kosten und Mehraufwände der Montagekostenposition im Angebot textlich gesondert aufführen",
    "Bei allen Kundenbesprechungen ein Besprechungsprotokoll erstellen – am besten am selben Tag, spätestens am nächsten Tag",
    "Auftragsbestätigungen mit dem Kunden textlich und rechtschreibfehlerfrei durchgehen und bestätigen; die Unterschrift auf der AB ist dringend erforderlich",
    "Änderungen als Nachtrags- bzw. Änderungsposition mit Verweis auf die zugehörigen Positionen im selben Projekt einfügen; bei größeren Aufträgen ein neues Projekt in Profacto mit Hinweis auf die Änderungs- und Nachtragssituation",
    "Bürgschaftswünsche und -forderungen dem Kunden gesondert in Rechnung stellen und bei Anforderung der Kaution mitteilen",
    "Bei projektrelevanten Informationen Geschäftsführer bzw. Abteilungsleiter ins CC nehmen",
    "Materialbestellungen optimiert bestellen: ab 1.500 € bei 3 Lieferanten anfragen",
    "Ist der strategische Einkauf gesetzt: benötigte Materialien dem jeweiligen Einkäufer zur Einforderung der Angebote übergeben",
    "Auftragsbestätigungen der bestellten Materialien unmittelbar nach Erhalt prüfen und ggf. ändern",
    "Rechnungen: Lieferantenrechnungen nach Erhalt digital prüfen und freigeben; Kundenrechnungen zur Prüfung und Freigabe an die Geschäftsleitung, die sie dem Kunden zustellt",
    "Wartungsverträge können individuell angeboten werden – sinnvoll im Businessbereich (Büros, Praxen, Kanzleien)",
    "Restarbeiten und Pendenzen umgehend bearbeiten und erledigen – essenziell für den wirklichen Erfolg der Projekte (Vertrieb kann einbezogen werden, Abnahmeprotokoll)",
    "Nach 3 Monaten (auch vom Vertrieb) eine Nachfrage zum Zustand der Einbauten senden",
    "2 x wöchentlich Statusbericht bzw. Gespräch zum Stand deiner Projekte – es gilt die „Bringpflicht“",
    "Projekte ab 100.000 €: Werkvertrag erstellen",
  ],
  [
    "Alleingänge und egoistisches Handeln, das zu Missstimmung und Schaden für das Unternehmen führt",
    "Besprechungen ohne Mitschrieb",
    "Mangelnde Kommunikation zum Kunden (zu spätes Antworten, träge Informationsübergabe, schwammige Liefertermine)",
    "Der Versuch, Fehler zu vertuschen",
    "Weitergabe von Internas an Dritte oder Unberechtigte – führt zur Kündigung",
    "Freche Aussagen gegenüber Kunden",
    "Überheblichkeit gegenüber Kollegen",
    "Fernbleiben von Teamevents und Teambildungsmaßnahmen",
    "Mangelnder geistiger Einsatz für Weiterentwicklungen und Projektoptimierungen",
    "Das „Nicht kümmern“ um die eigenen Projekte – führt zur Degradierung oder im Härtefall zur Kündigung",
  ]
);

const KONSTRUKTION = thema(
  "Büro",
  "Konstruktion",
  [
    "Rückwände in den Korpusseiten einnuten",
    "Sockelhöhe bei Einbauschränken immer 80mm; Fronten werden jeweils hoch- oder runtergezogen",
    "Seiten der Korpen gehen durch, Böden sitzen zwischen den Seiten; situationsbedingt bei langer Abwicklung gehen die Böden durch",
    "Lochreihen 70mm von der Vorderkante, Lochdurchmesser 3mm; 3. Lochreihe bei schwer belasteten Tablaren",
    "Lochreihe A immer als 3er-Block je Tablar-Position; Lochreihe B: Lochraster 64mm bei geschlossenen Korpen",
    "LED-Schrankbeleuchtung von VK Mitte 34mm, 4mm FN Tape",
    "Sockelfüße auf der Unterseite der Böden vorbohren; Rückstand von der Korpuskante bei Küchen: Sockel 90mm, oben 40mm bis Anschlag; bei Schränken 20mm",
    "Seitliche Blenden frontbündig",
    "Kühlschrank-Belüftung: Zugluft immer oben und unten einplanen",
    "Korpen immer mit schwarzen Korpusverbindern planen, Durchmesser 5mm",
    "Beschläge von BLUM: Topfbänder jeglicher Ausführung, Legraboxen, Klappenbeschläge, Korpusauszüge",
    "Schubladeneinsätze von Ambia; Standard Küchenbesteck: 1x Besteckeinsatz, 1x Rahmen 100mm Breite, 1x 200mm Breite",
    "Anti-Rutschböden überall: in allen Küchenunterschränken und Hochschränken",
    "Formverleimungen und runde Bauteile doppellagig beplanken",
    "Mit dem Montagegedanken konstruieren: auf „clevere“ Konstruktionen setzen, die die Montage erleichtern",
    "Einheitliche Planköpfe und Beschriftungen in den Zeichnungen, professionelle und einheitliche Layouts für Kunden",
    "Schränke ab 900er Breite zerlegbar konstruieren (Clamex)",
    "Bei der Detailausarbeitung die Qualität als obersten Gedanken im Auge behalten",
    "Küchenplanung: Gerätesteckdosen immer in der Nische des Geräts, mittig und 150mm vom Unterboden",
    "Deckenblenden min. 40mm (abhängig vom Innenarchitekten)",
    "Ggf. Fronten oben und unten überstehen lassen; Hängeschränke immer an der überstehenden Front von unten öffnen",
    "Multiplex als Formgeber bei Kleiderschränken ohne Zwischenbefestigung: Lichte 1400mm über die gesamte Breite konstruieren",
    "LED-Boards: Einfräsprofile zwingend einplanen",
    "Revisionsklappen in den unteren Böden einplanen: 248mm x 248mm, mittig eingesetzt (Spüle anders)",
  ],
  [
    "Rückwände stumpf aufschrauben",
    "Seiten ohne Kanten planen",
    "Die Optik durch Erleichterung der Konstruktion verändern – Optik und Design dürfen nicht verändert werden!",
    "Eigenständig entscheiden, Elemente wegzulassen oder zu verändern",
    "Materialänderungen ohne Rücksprache",
    "Keine Blenden, Planung ohne Luft zu Wänden, Decke usw.",
    "Zu schwere Konstruktionen, wenn es deutlich leichter geht (z. B. Schiebetüren)",
  ]
);

const STRATEGISCHER_EINKAUF = thema(
  "Büro",
  "Strategischer Einkauf",
  [
    "Ab einem Bestellwert von 1.500 € insgesamt 3 Vergleichsangebote einholen",
    "Jedes Jahr Lieferantengespräche, um neue Konditionen zu verhandeln",
    "Lieferanten nach A, B, C klassifizieren und ein Ranking erstellen",
    "Bestellten Umsatz jeden Monat auf den aktuellen Stand bringen",
    "Erweiterte Lieferantensuche monatlich vorstellen, spätestens bis zum 28. des Monats",
  ],
  [
    "Materialien ohne Vergleich bestellen",
    "Durch Bekanntschaft teurere Preise durchwinken",
    "Aufgaben mit „keine Zeit“ nicht erledigen",
    "Keine Eigeninitiative bei Kosteneinsparung",
  ]
);

// ─── Vertrieb ─────────────────────────────────────────────────────────────────

const VERTRIEB = thema(
  "Vertrieb",
  "Vertrieb",
  [
    "Wöchentliches Meeting zu Strategie und Information über die getätigten Termine",
    "Immer elegantes und gutes Auftreten in Kleidung und Artikulation",
    "Neue Projektwerte müssen stetig steigen: mindestens 3 Grundgehälter je Monat als Unternehmensertrag",
    "Kundennachbetreuung regelmäßig abstimmen und prüfen – Vollverantwortung im Vertrieb",
  ],
  [
    "Privatfahrten als Termine angeben",
    "Fehlendes Engagement bei der Kundengewinnung",
    "Unangemessene Kleidung",
    "Unangemessenes Verhalten in der Öffentlichkeit",
  ]
);

// ─── Werkstatt ────────────────────────────────────────────────────────────────

const MASCHINEN = thema(
  "Werkstatt",
  "Maschinen",
  [
    "Wartungen immer umgehend nach Anzeige erledigen",
    "Beschädigungen sofort melden",
    "Jede Maschine hat einen Maschinenpaten – er ist für ihren einwandfreien Zustand zuständig",
    "Maschine jeden Tag von Abschnitten und grobem Schmutz reinigen, 1 x wöchentlich gründlich säubern",
    "Optimaler Zustand aller Werkzeuge und Handmaschinen: Schärfe, Vollständigkeit, Zustand",
    "Nach einer Montage Werkzeug und Handmaschinen komplett sichten, prüfen und reinigen; stumpfe Werkzeuge umgehend schärfen",
    "Neubestellungen von Werkzeugen, Vakuumsaugern usw. für CNC-Anlagen sowie von Handwerkzeugen und Handmaschinen gibt die Geschäftsführung frei",
    "Jeden Abend: Leimbecken der Kantenanleim IMMER ausbauen, Werkzeug in der 5-Achs-CNC IMMER aufräumen, Maschinen abschalten",
    "Spaltkeil der Kreissäge nach Entnahme bei Arbeitsende immer wieder einbauen",
    "Akkus immer von den Handmaschinen trennen",
    "Stumpfes Werkzeug wöchentlich mit dem Schärfdienst kontrollieren",
  ],
  [
    "Wartungen absichtlich nicht erledigen",
    "Beschädigungen oder Crashs nicht melden",
    "Werkzeuge, Maschinen oder Handmaschinen ohne Genehmigung mitnehmen (Diebstahl)",
    "Anlagen, Handmaschinen oder Werkzeug mutwillig oder fahrlässig zerstören",
    "Leimbecken vergessen auszubauen – großer Schaden möglich!",
  ],
  "Nur perfekt gewartete Anlagen und scharfes Werkzeug erzeugen die optimale Qualität."
);

const CNC = thema(
  "Werkstatt",
  "CNC-Bearbeitung",
  [
    "Übergabe von der Station Kante und vom Projektleiter inklusive Sortierung",
    "Wenn möglich, die Doppelbelegung der CNC bevorzugen",
    "Standardprogramme in Absprache mit den Konstrukteuren stetig weiterentwickeln",
    "Dauerhafte Qualitätskontrolle aller Bauteile",
    "Detaillierte Übergabe von der CNC an den Bankraum",
    "Etwaige Fehler grundsätzlich umgehend kommunizieren",
    "Sauger immer in die Caves einräumen",
    "Maschine täglich sauber verlassen",
    "Förderbandkiste bei Füllstand leeren",
    "Hinteren Bereich der CNC-Anlage 1x wöchentlich säubern; Führungsstangen vorn und hinten mit einem Tuch, befeuchtet mit Gleitmittel",
    "Drillkörper bzw. Bohrerbereich 1x im Halbjahr absaugen",
    "Datensicherung nach Anzeige durchführen",
    "4-fach stauchbare Schläuche 1x jährlich kontrollieren",
    "Towerbereich stets sauber und aufgeräumt",
    "HSK-Aufnahmen und eingemessene Fräser monatlich säubern und entrosten",
    "Scharfes Werkzeug ist immer notwendig!",
  ],
  [
    "Stumpfes Werkzeug",
    "Unkontrolliertes Beschädigen der Sauger",
    "Keine Wartungen vornehmen",
    "Chaos rund um den CNC-Bereich",
    "Werkzeuge nicht autorisiert entnehmen oder wechseln",
    "Wildes Versuchen bei Werkzeugaufnahmen",
  ]
);

const BANKRAUM = thema(
  "Werkstatt",
  "Bankraum",
  [
    "Deinen Arbeitsplatz bis zum Feierabend aufräumen",
    "Du bist für dein eigenes Werkzeug verantwortlich: Geht es durch Unachtsamkeit oder mutwilliges Abbrechen verloren (Entfremdung ist grob fahrlässig), besorgst du gleichwertigen Ersatz",
    "Unfallschutz (BG-Norm): Druckluftschläuche nach Gebrauch zeitnah aufräumen",
    "Böden der Werke täglich kehren bzw. reinigen",
    "Reste, Abfälle und verfräste Teile umgehend aus den Räumen entfernen – gegen den „Broken Window“-Effekt",
    "Plan- und Projektordner immer vollständig von Werk 1 an Werk 2 übergeben",
    "Bodenmarkierungen beachten, Verkehrswege frei zugänglich halten",
    "Sozialräume sauber halten",
    "Tagesziel definieren und die Umsetzung kontrollieren",
    "Übergabe für die Vormontage",
    "Alle Teile während der Vormontage einer Qualitätssichtung unterziehen",
    "Etwaige Fehler umgehend kommunizieren",
    "Ablauf koordinieren, um Prozess und Effektivität am schnellsten sicherzustellen (unnötige Arbeitsplätze, leere Paletten usw.)",
    "Zügigen Fortschritt des Ablaufs immer im Auge behalten",
    "Beschlägecheck, um die Vollständigkeit sicherzustellen",
  ],
  [
    "Öllappen zerknüllt in den Müll werfen oder in der Schreinerei liegen lassen – Achtung Brandgefahr!",
    "Leimroller vergessen zu reinigen",
    "Vollgestellte Ecken mit Resten und Abfällen",
  ],
  "Gilt für Werk 1 und Werk 2."
);

const OBERFLAECHE = thema(
  "Werkstatt",
  "Oberfläche und Lackierbereich",
  [
    "Der Projektleiter stellt Übergabe (Informationsübergabe) und Sortierung der zu lackierenden Teile sicher und prüft vor dem Lackieren, ob die Lacke für den Auftrag vollständig sind",
    "Die Definition der Lackoberflächen steht auf den Plänen",
    "Tadelloser Vorschliff und Reinigung bzw. Entfettung der zu lackierenden Oberflächen",
    "Idealbedingungen schaffen: Zeit- und Raumorganisation",
    "Sauberkeit von Raum und Geräten (Niederdruckgerät, Becherpistole, Waage usw.) ist Grundvoraussetzung für eine optimale Oberflächenqualität; Filtermatten regelmäßig tauschen",
    "Standard-Öloberfläche: Natur, Grundierung Grundierlackierung, Endschicht Hartwachs, nicht angefeuert; mit Anfeuerung 2K-Terrassenöl-Anforderung (Musteranforderung!)",
    "Standard-Lackierung: Mattlack Natur, Grundierung Hesse-Stumpfmatt, Endlack Extra-matt-Lack Hesse",
    "Schliff: Grundschliff Furnier/Massivholz 180 Korn, Zwischenschliff Öle und Lacke 320 Korn",
    "Nextel: Grundlack spätestens innerhalb 24 Std. mit Endlack lackieren – Werkzeug für Nuten und Kanten sichten und Muster erstellen!",
    "Muster nicht aus „Resten“ erstellen, optimal aus der Originalcharge; alle Muster genau beschriften (Mischungsverhältnisse, Schliff usw.)",
    "Mischungsverhältnisse immer auf 1000ml gesamt rechnen: 1:10 heißt 900ml Grundmaterial und 100ml Farbe",
    "Düsen: Füller grundsätzlich 2,5, Klarlack 1,8, Nextel maximal 2.0",
  ],
  [
    "Offene Lackreste im Lackierraum",
    "Den Lackierraum unsauber verlassen",
    "Lackierpistolen ungereinigt stehen lassen",
    "Lackieren ohne Absauganlage",
    "Öllumpen zerknüllt in der Schreinerei liegen lassen",
  ]
);

const VERPACKUNG = thema(
  "Werkstatt",
  "Verpackung und Logistik",
  [
    "Beschriftung und Inhalt auf jeder Palette – Palettenbeschriftungsblätter vom Büro",
    "Bauteile intelligent stapeln, unnötiges Umstapeln verhindern",
    "Projektmappen an der jeweiligen Bearbeitungsstation (Plastikbehälter)",
    "Korrekt zeitstempeln – je Kostenstelle!",
    "Resteoptimierung im Plattenlager 1x im Monat",
    "Lagerbeschriftungen immer auf dem Stand halten",
    "Lagerlisten Werk 1 und Werk 2 immer auf dem aktuellen Stand halten",
    "Arbeitsplatz immer optimieren: leere Paletten aus dem Arbeitsbereich entfernen, unnütz errichtete Arbeitsplätze entfernen – Platz ist Luxus!",
    "Montage- und Verpackungsareale immer vollständig und sauber",
    "Beschlägelieferungen intern prüfen",
  ],
  ["Ohne Beschriftung, ohne Übergabe", "Falsche Stapelung", "Schlecht gegurtet", "Falsche Prozessorganisation"],
  "Auch interne Logistik."
);

const PALETTE: OnboardingFolie[] = [
  {
    art: "zeilen",
    eyebrow: "Werkstatt · Verpacken auf Palette · 1 von 3",
    titel: "Palette und Möbelteile vorbereiten",
    punkte: [
      { titel: "Palettentyp", text: "Passend zu Größe und Gewicht der Möbelteile wählen (z. B. Euro-Palette, Einwegpalette)." },
      { titel: "Grundplatte", text: "Muss immer 2cm rundum vom Verpackungsstück überstehen." },
      { titel: "Palette prüfen", text: "Intakt, stabil und frei von Schäden; vor Gebrauch reinigen." },
      { titel: "Schutz", text: "Möbelteile mit Schutzmaterial (z. B. Schaumstoff, Luftpolsterfolie) umwickeln, Ecken und Kanten mit Kantenschutzprofilen sichern." },
      { titel: "Oberflächen", text: "Empfindliche Oberflächen zusätzlich mit Folie oder Papier abdecken – bei lackierten Oberflächen nur Schaumfolie oder Wachspapier." },
      { titel: "Palettengrößen", text: "Liste der Palettenabmessungen inkl. Gewicht für die Verzollung erstellen." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Werkstatt · Verpacken auf Palette · 2 von 3",
    titel: "Platzieren und sichern",
    punkte: [
      { titel: "Schwere Teile unten", text: "Und die Last gleichmäßig verteilen, damit nichts kippt." },
      { titel: "Kein Überstand", text: "Keine Teile ragen über die Palettenränder." },
      { titel: "Fronten", text: "Immer zueinander, innenseitig der Palette stapeln." },
      { titel: "Fixierung", text: "Möbelteile mit Umreifungsband, Spanngurten und Stretchfolie fest an der Palette fixieren." },
      { titel: "Zwischenlagen", text: "Bei mehreren Schichten (z. B. Karton, Schaumstoff) gegen Druckstellen; die obere Schicht mit Stretchfolie oder Netz sichern." },
      { titel: "Unten mehrmals stretchen", text: "Damit nichts auf der Palette verrutscht!" },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Werkstatt · Verpacken auf Palette · 3 von 3",
    titel: "Abschließen, kennzeichnen, transportieren",
    punkte: [
      { titel: "Zusätzlich sichern", text: "Ecken- und Kantenprofile anbringen, Ladung mit Kunststoff- oder Umreifungsbändern sichern." },
      { titel: "Spanngerät", text: "Eingestellte Spannung prüfen – Standard 400 N (leichte Bauteile), schwere Sicherung 1200 N." },
      { titel: "Kennzeichnung sichtbar", text: "Z. B. „Vorsicht zerbrechlich“, „Nicht stapeln“, Lieferadresse bzw. Kunde (Anfangsbuchstaben Vor- und Nachname), Projektnummer, Inhaltsangabe." },
      { titel: "Dokumentation", text: "Verpackung und Sicherung dokumentieren, ggf. Fotos als Nachweis bei Transportschäden." },
      { titel: "Lagerung", text: "Trocken und sauber bis zum Transport; vor der Abholung prüfen, ob alle Sicherungen intakt sind." },
      { titel: "Verladen", text: "Im Lkw auf korrekte Ladungssicherung achten (z. B. Antirutschmatten, Spanngurte)." },
    ],
  },
];

// ─── Montage ──────────────────────────────────────────────────────────────────

const MONTAGE = thema(
  "Montage",
  "Montage",
  [
    "Vor Montageantritt Übergabe bzw. Besprechung mit den Projektbeteiligten – vollständige Montage- und Installationspläne übergeben!",
    "Bestandsböden vor Montagebeginn schützen: Floorliner, wenn nicht schon bauseits vorhanden",
    "Sauber und lärmangemessen arbeiten – Werkzeuge liegen nicht wild verteilt in der Wohnung",
    "Zwischendurch immer wieder für Ordnung sorgen",
    "Den kompletten Montageablauf mehrmals im Kopf durchgehen, damit alle Werkzeuge und Hilfsutensilien dabei sind",
    "Die Autos kommen immer sauber beim Kunden an",
    "Müll immer am gleichen Tag entsorgen",
    "Alle Flächen geputzt zur Abnahme hinterlassen",
    "Firmenkleidung sauber und gut duftend tragen",
    "Was in der Werkstatt vorbereitet werden kann, muss auch vorbereitet werden – Montageoptimierung",
    "Freundliche Kommunikation mit dem Kunden – egal, wie er selbst ist",
    "Mehrarbeiten mit der Geschäftsführung absprechen und freigeben lassen",
    "Nach der Montage das Fahrzeug entladen und reinigen",
    "Werkzeuge unmittelbar (spätestens am nächsten Tag) auf Vollständigkeit, Sauberkeit und Schärfe prüfen und verräumen",
    "Zurrwerkzeug und logistische Hilfen vor und nach der Montage prüfen und je Crafter bestücken: Spanngurte 2 starke, 5 kleine, Handstretchfolie, 2 Decken (saubere Ausführung), Kantenschutz Karton",
    "Bei Fremdmontage: alles beschriften, Beschlägekiste sowie Montage- und Installationspläne mitgeben",
    "Schäden der Kleinmaschinen umgehend melden",
    "Bei Anlieferungen mit den Craftern immer die Gegenstände sichern",
  ],
  [
    "Ohne Montagebesprechung auf die Montage fahren",
    "Stumpfes Werkzeug",
    "Unvollständiges Werkzeug",
    "Ohne Kontrolle der Vollständigkeit aller Teile auf die Baustelle fahren",
    "Losfahren, ohne die Tankanzeige zu kontrollieren",
    "Adapter bei Schweizer Baustellen vergessen",
    "Vor dem Kunden jammern und sich beschweren!",
    "Kunden beleidigen oder anmotzen",
    "Werkzeugchaos während der Montage",
  ]
);

const KFZ = thema(
  "Montage",
  "KFZ-Flotte",
  [
    "1x wöchentlich in die Waschanlage, Innenraum säubern",
    "Fehlermeldungen, Service, TÜV und Abgasuntersuchung umgehend im Büro melden; Reifenwechsel rechtzeitig anmelden",
    "Unfälle unmittelbar melden",
    "Fahrtenbuch zwingend führen – Fragen dazu im Büro",
    "Tankkarte nach dem Tanken im Büro abgeben",
    "KFZ-Benutzung im Büro angeben und im KFZ-Kalender eintragen",
  ],
  ["Rauchen in den Autos", "Unfälle nicht angeben", "Verschütteten Kaffee nicht aufräumen", "Essensreste liegen lassen"]
);

/** Thema eines Bereichs; `id` ist stabil (employees.onboarding_themen), nie umbenennen. */
export type BereichThema = { id: string; titel: string; folien: OnboardingFolie[] };
export type BereichInhalt = { titel: string; themen: BereichThema[] };

export const BEREICHE: Record<Bereich, BereichInhalt> = {
  buero: {
    titel: "Büro",
    themen: [
      { id: "auftragsabwicklung", titel: "Auftragsabwicklung", folien: AUFTRAGSABWICKLUNG },
      { id: "konstruktion", titel: "Konstruktion", folien: KONSTRUKTION },
      { id: "einkauf", titel: "Strategischer Einkauf", folien: STRATEGISCHER_EINKAUF },
    ],
  },
  vertrieb: { titel: "Vertrieb", themen: [{ id: "vertrieb", titel: "Vertrieb", folien: VERTRIEB }] },
  werkstatt: {
    titel: "Werkstatt",
    themen: [
      { id: "maschinen", titel: "Maschinen", folien: MASCHINEN },
      { id: "cnc", titel: "CNC-Bearbeitung", folien: CNC },
      { id: "bankraum", titel: "Bankraum", folien: BANKRAUM },
      { id: "oberflaeche", titel: "Oberfläche und Lackierbereich", folien: OBERFLAECHE },
      { id: "verpackung", titel: "Verpackung und Logistik", folien: VERPACKUNG },
      { id: "palette", titel: "Verpacken auf Palette", folien: PALETTE },
    ],
  },
  montage: {
    titel: "Montage",
    themen: [
      { id: "montage", titel: "Montage", folien: MONTAGE },
      { id: "kfz", titel: "KFZ-Flotte", folien: KFZ },
    ],
  },
};

/** Alle Folien eines Bereichs in Reihenfolge. */
export function folienDesBereichs(b: Bereich): OnboardingFolie[] {
  return BEREICHE[b].themen.flatMap((t) => t.folien);
}

/** Alle Bereichsthemen in Anzeige-Reihenfolge, mit Bereich. */
export const ALLE_BEREICH_THEMEN: (BereichThema & { bereich: Bereich })[] = BEREICH_KEYS.flatMap((b) =>
  BEREICHE[b].themen.map((t) => ({ ...t, bereich: b }))
);

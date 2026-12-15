/**
 * lib/onboarding/regeln.ts
 * Grundregeln (Leitfaden Kapitel 1,1) und Qualität (Kapitel 5) für alle Mitarbeiter.
 * Texte freigegeben am 15.12.2026 (docs/ONBOARDING_FOLIEN.md).
 *
 * Regeln ändern (docs/ONBOARDING.md): Text hier anpassen, REGELN_VERSION erhöhen und einen
 * Eintrag in REGELN_NEUERUNGEN anlegen. Wer eine ältere Version bestätigt hat, sieht dann
 * beim Login einmalig die Neuerungen.
 */

import type { BestaetigungFolie, OnboardingFolie, RegelNeuerung } from "./typen.ts";

/** Stand der Regeln (sortierbar: JJJJ-MM, bei mehreren Änderungen im Monat JJJJ-MM-2 …). */
export const REGELN_VERSION = "2026-12";

/** Neuerungen gegenüber älteren Ständen, neueste zuerst. Anfangs leer. */
export const REGELN_NEUERUNGEN: RegelNeuerung[] = [];

export const GRUNDREGELN_FOLIEN: OnboardingFolie[] = [
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Arbeitszeit und Pünktlichkeit",
    punkte: [
      { titel: "Arbeitszeiten", text: "Montag–Donnerstag 7.30 Uhr – 17.00 Uhr, Freitag 7.30 Uhr – 14.00 Uhr." },
      { titel: "Pünktlichkeit ist ein Muss", text: "Zu spät kommen musst du entschuldigen, und es braucht einen triftigen Grund." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Urlaub und Krankmeldung",
    punkte: [
      { titel: "Urlaub", text: "So früh wie möglich beantragen, mindestens 4 Wochen vor Urlaubsantritt." },
      { titel: "Krankmeldung", text: "Telefonisch am Abend vorher oder am jeweiligen Morgen vor 7.30 Uhr." },
      { titel: "Attest", text: "Ab dem ersten Tag vom Arzt bescheinigen lassen und nach dem 2. Tag dem Büro zustellen." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Ordnung und Sauberkeit",
    punkte: [
      { titel: "Maschinen abends aus", text: "Alle Maschinen (z. B. CNC, Kantenanleim, Kompressor, Kreissäge) schaltest du bei Beendigung des Arbeitstages ab." },
      { titel: "KFZ", text: "1x in der Woche reinigen." },
      { titel: "Täglich", text: "Gemeinschaftsräume und Werkstätten reinigen (vorrangig die Lehrlinge)." },
      { titel: "Wöchentlich", text: "Generelles vertieftes Aufräumen – ab 12.00 Uhr Lehrlinge, ab 13.00 Uhr Gesellen." },
      { titel: "Einteilung", text: "Diese Arbeiten teilt die Werkstattleitung ein." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Verhalten",
    punkte: [
      { titel: "Handy", text: "Private Nutzung nur in der Pause." },
      { titel: "Erscheinung", text: "Auf gepflegtes Aussehen und Achtsamkeit beim Körpergeruch legen wir großen Wert. Sauberkeit ist Voraussetzung." },
      { titel: "Alkohol", text: "Während der Arbeitszeit strengstens untersagt." },
      { titel: "Cannabis", text: "Cannabis und bewusstseinsverändernde Mittel sind strengstens untersagt." },
      { titel: "Rauchen im KFZ", text: "Strengstens untersagt." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Melden und Ehrlichkeit",
    punkte: [
      { titel: "Schäden sofort melden", text: "Schäden jeglicher Art (z. B. Material fällt runter, Schrank fällt um, Unfall KFZ, Crash an CNC-Maschinen) meldest du umgehend deinem Vorgesetzten." },
      { titel: "Fehler", text: "Nicht vertuschen." },
      { titel: "Internas", text: "Die Weitergabe von Internas an Dritte oder Unberechtigte führt zur Kündigung." },
      { titel: "Lebenssituation", text: "Zukunftspläne oder Änderungen deiner Lebenssituation teilst du umgehend mit." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Firmeneigentum",
    punkte: [
      { titel: "KFZ privat", text: "Die Privatnutzung musst du anfragen, und sie muss bewilligt werden." },
      { titel: "Material", text: "Materialien aus der Schreinerei musst du erfragen, und ihre Verwendung muss bewilligt werden." },
      { titel: "Diebstahl", text: "Führt zur Kündigung." },
    ],
  },
  {
    art: "zeilen",
    eyebrow: "Grundregeln · für alle",
    titel: "Werkstatt und Montage",
    punkte: [
      { titel: "Montageoptimierung", text: "Was in der Werkstatt vorbereitet werden kann, muss auch vorbereitet werden!" },
      { titel: "Auf der Montage", text: "Starkstrom- und Wasseranschlüsse werden generell nicht erledigt." },
    ],
  },
];

export const QUALITAET_FOLIEN: OnboardingFolie[] = [
  {
    art: "titel",
    eyebrow: "Qualität",
    titel: "Streben nach Perfektion",
    lead: "Das Streben nach Perfektion muss immer oberste Priorität haben.",
  },
  {
    art: "zeilen",
    eyebrow: "Qualität",
    titel: "Kontrolle",
    punkte: [
      { titel: "Bedingungslose Kontrolle", text: "Beschädigungen, Farbunterschiede, Maserungen, Risse, Abplatzer, Kanten, Sauberkeit." },
      { titel: "Sichtkanten", text: "Jede Sichtkante am Korpus wird mit der gleichen Dekorfarbe ummantelt bzw. bekantet – bestenfalls in der identischen Farbgebung des Originalmaterials." },
      { titel: "Beschädigungen", text: "Meldest du immer sofort beim ersten Sichten der Werkstattleitung." },
    ],
  },
  {
    art: "dos-donts",
    eyebrow: "Qualität · 1 von 2",
    titel: "Do's und Don'ts",
    dos: [
      "Leimfugen zwischen Trägerplatte und Kante mit einem Minimum an Sichtbarkeit; runde und gebrochene Kanten perfekt mit Ziehklinge und Schwabbelscheibe",
      "Fasen von Anfang bis Ende perfekt, mit den charakteristischen 2 Kanten; Maßgenauigkeit an allen Bauteilen; bei Massivholz keine Brandstellen",
      "Gehrungen mit Tape über die gesamte Länge versiegeln und verleimen – so quillt die Gehrung zwischen den Tapestreifen nicht auf",
      "Alle Schrauben bündig mit der Oberfläche einschrauben (Senkkopfschrauben)",
      "Alle Teile eines Korpus mit bündiger Vorderkante – Rückstände von Boden zu Seite sind nicht zulässig",
      "Alle konstruktiven Kanten brechen",
    ],
    donts: [
      "Dellen an Kanten und Flächen",
      "Sichtbare Span- oder MDF-Kanten unbehandelt",
      "Kratzer in den Sichtflächen",
      "Aufwulstungen bei den Kanten",
      "Spanplattenabplatzer",
      "Offene verleimte Verbindungen (z. B. auf Gehrung verleimte Elemente)",
    ],
  },
  {
    art: "dos-donts",
    eyebrow: "Qualität · 2 von 2",
    titel: "Do's und Don'ts",
    dos: [
      "Farbunterschiede sind nicht zulässig",
      "Zerstörte oder heruntergefallene Ware sofort dem Vorgesetzten melden",
      "Schlösser und LED-Beleuchtungen auf Gängigkeit prüfen",
      "Massivholz: 6-Augen-Prinzip – das Holzbild entscheiden Werkstattleitung und Abteilungsleitung gemeinsam",
      "Alle Handbücher und Garantien der Einbaugeräte komplett in den Grabner-Übergabeordner des Projekts",
      "Montageleisten zur Verschraubung vorbohren",
    ],
    donts: [
      "Unsaubere Verschraubungen (z. B. zwei Korpen mit zu weit eingedrehten Schrauben und dadurch Spanplattenabplatzer)",
      "Lockere Rückwände (z. B. vergessene Schrauben an den Konstruktionsböden)",
      "Nicht geputzt verpacken",
      "Farbunterschiede an den ABS-Kanten",
      "Fasen „vernudeln“: vorn größer als am Ende, Aussetzer zwischendrin",
      "Ausgerissene Fachbodenbohrungen",
    ],
  },
];

export const BESTAETIGUNG_FOLIE: BestaetigungFolie = {
  art: "bestaetigung",
  titel: "Alles gelesen?",
  hinweis: "Sicherheits- und Maschineneinweisungen erhältst du persönlich im Betrieb.",
  checkbox: "Ich habe die Regeln gelesen und verstanden",
  button: "Bestätigen",
};

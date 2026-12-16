import type { OnboardingFolie } from "./typen.ts";

/**
 * Hintergrund-Motiv je Folie (ab Grundregeln bis „Die Schlutte“): passend zum Thema über Stichworte in Eyebrow und
 * Titel. Gezeichnet in components/onboarding/FolieSymbol.tsx. Reihenfolge der Regeln zählt (erste passende gewinnt).
 */
export type MotivArt =
  | "rakete" | "uhr" | "kalender" | "lupe" | "diamant" | "ordnung" | "personen" | "glocke" | "auto" | "schloss"
  | "handy" | "kacheln" | "zeichnung" | "zahnrad" | "oberflaeche" | "palette" | "werkzeug" | "dokument" | "gerda" | "haken";

const REGELN: [RegExp, MotivArt][] = [
  [/Geschafft|Los geht/i, "rakete"],
  [/Arbeitszeit|Pünktlich/i, "uhr"],
  [/Urlaub|Abwesenheit|Krank/i, "kalender"],
  [/Kontrolle|Abnahme/i, "lupe"],
  [/Perfektion|Qualität/i, "diamant"],
  [/Ordnung|Sauberkeit|Bankraum/i, "ordnung"],
  [/Verhalten|Konto/i, "personen"],
  [/Melden|News|Feedback/i, "glocke"],
  [/KFZ/i, "auto"],
  [/Firmeneigentum|Login|Anmelden/i, "schloss"],
  [/Handy|Visitenkarte/i, "handy"],
  [/Startseite|Navigation|Vorlagen/i, "kacheln"],
  [/Konstruktion|PandaCAD/i, "zeichnung"],
  [/Maschinen|CNC/i, "zahnrad"],
  [/Oberfläche|Lack/i, "oberflaeche"],
  [/Verpack|Palette|Warenbestand|Bestellliste|Einkauf/i, "palette"],
  [/Werkstatt|Montage/i, "werkzeug"],
  [/Auftrag|Vertrieb|Auslagen|Beleg|Büro/i, "dokument"],
  [/Gerda/i, "gerda"],
];

export function motivFuer(folie: OnboardingFolie): MotivArt {
  if (folie.art === "bestaetigung") return "haken";
  const text = `${"eyebrow" in folie ? folie.eyebrow : ""} ${folie.titel}`;
  for (const [muster, art] of REGELN) if (muster.test(text)) return art;
  return folie.art === "dos-donts" ? "diamant" : "ordnung";
}

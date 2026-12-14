/**
 * Prompt-Zusammenbau der App Visu (rein, getestet). Der Prompt ist englisch und wird je Version vollständig gespeichert.
 * Platzhalter im Basis-Prompt: {ansicht_hinweis}, {boden_prompt}, {wand_prompt}, {licht_prompt}.
 * Verschärfung (Auto-Retry): {qc_befunde}.
 */

export type PromptTeile = {
  basis: string;
  boden: string;
  wand: string;
  licht: string;
  /** Englischer Zusatzhinweis zur Ansicht (Vorprüfung/Nutzer); leer = Zeile entfällt. */
  hinweis?: string | null;
  /** Verschärfungs-Baustein mit {qc_befunde}; nur beim Neurechnen nach „Fehler“. */
  verschaerfung?: string | null;
  /** Befunde der Prüfung, die ausdrücklich verboten werden. */
  befunde?: readonly string[];
};

/** Einzeiliger, bereinigter Text (keine Zeilenumbrüche/Steuerzeichen aus Freitext in den Prompt). */
export function bereinige(text: string | null | undefined): string {
  return (text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Satz mit Punkt am Ende (für Bausteine, die in einen Satz eingesetzt werden). */
function satz(text: string): string {
  const t = bereinige(text);
  if (!t) return t;
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

export function befundeText(befunde: readonly string[]): string {
  const liste = [...new Set(befunde.map(bereinige).filter(Boolean))];
  return liste.length ? liste.join("; ") : "any new element, opening or color change";
}

/** Prompt aus Bausteinen. Platzhalter werden genau einmal ersetzt; Werte werden nicht erneut ausgewertet. */
export function bauePrompt(t: PromptTeile): string {
  const werte: Record<string, string> = {
    "{ansicht_hinweis}": bereinige(t.hinweis),
    "{boden_prompt}": satz(t.boden),
    "{wand_prompt}": satz(t.wand),
    "{licht_prompt}": satz(t.licht),
  };
  // Ohne Hinweis entfällt seine Zeile ganz (sonst stünde eine Leerzeile im Prompt).
  const basis = werte["{ansicht_hinweis}"] ? t.basis : t.basis.replace(/^[ \t]*\{ansicht_hinweis\}[ \t]*(\r?\n|$)/gm, "");
  const prompt = basis
    .replace(/\{ansicht_hinweis\}|\{boden_prompt\}|\{wand_prompt\}|\{licht_prompt\}/g, (m) => werte[m] ?? m)
    .replace(/[ \t]+$/gm, "")
    .trim();
  if (t.verschaerfung) {
    const zusatz = t.verschaerfung.replace(/\{qc_befunde\}/g, () => befundeText(t.befunde ?? []));
    return `${prompt}\n${zusatz.trim()}`;
  }
  return prompt;
}

/**
 * Eingabeverhalten der Abnahme-Felder (iPad/Safari): keine Autokorrektur, keine Rechtschreib-Unterstreichung,
 * Satzanfang groß. Reine Funktion, damit sie ohne Browser testbar ist; angewendet von `EingabeSchutz`.
 */
export type FeldAttribute = { autocorrect: "off"; autocapitalize: "none" | "sentences"; spellcheck: "false"; autocomplete: "off" };

/** Feldtypen, die keine Freitexteingabe sind (nicht anfassen). */
const AUSGENOMMEN = new Set(["checkbox", "radio", "file", "date", "time", "datetime-local", "number", "range", "color", "hidden", "button", "submit"]);

/** Attribute für ein Feld, oder null, wenn das Feld unverändert bleibt. E-Mail/URL/Telefon: keine Großschreibung. */
export function attributeFuerFeld(tag: string, typ: string | null): FeldAttribute | null {
  const t = tag.toLowerCase();
  if (t !== "input" && t !== "textarea") return null;
  const typName = (typ ?? "text").toLowerCase();
  if (t === "input" && AUSGENOMMEN.has(typName)) return null;
  const technisch = typName === "email" || typName === "url" || typName === "tel";
  return { autocorrect: "off", autocapitalize: technisch ? "none" : "sentences", spellcheck: "false", autocomplete: "off" };
}

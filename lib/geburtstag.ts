/**
 * lib/geburtstag.ts
 * Hat der angemeldete Mitarbeiter heute Geburtstag? Die Geburtstagsliste (Tabelle `birthdays`) kennt nur Namen,
 * meist Rufnamen („Manni“), und ist nicht mit `employees` verknüpft – deshalb der Abgleich über den Namen.
 */

/** Rufname in der Geburtstagsliste → Vorname im Mitarbeiter-Eintrag. */
const RUFNAMEN: Record<string, string> = {
  eddy: "edmund",
  manni: "manfred",
  tobi: "tobias",
};

function woerter(name: string): string[] {
  return name.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function vorname(wort: string): string {
  return RUFNAMEN[wort] ?? wort;
}

/** Nur ein Vorname in der Liste → Vornamen vergleichen; steht dort ein Nachname, muss der ganze Name passen. */
export function istGleichePerson(mitarbeiter: string, eintrag: string): boolean {
  const m = woerter(mitarbeiter);
  const e = woerter(eintrag);
  if (!m.length || !e.length || vorname(m[0]) !== vorname(e[0])) return false;
  return e.length === 1 || m.slice(1).join(" ") === e.slice(1).join(" ");
}

/** Beide Daten als YYYY-MM-DD. Der 29.02. zählt in Nicht-Schaltjahren am 01.03. (wie in der Status-Kachel). */
export function istJahrestag(geburtsdatum: string, heute: string): boolean {
  const jahr = Number(heute.slice(0, 4));
  const schaltjahr = (jahr % 4 === 0 && jahr % 100 !== 0) || jahr % 400 === 0;
  const tag = geburtsdatum.slice(5, 10);
  return (tag === "02-29" && !schaltjahr ? "03-01" : tag) === heute.slice(5, 10);
}

export function hatGeburtstag(
  mitarbeiter: string | null | undefined,
  geburtstage: { text: string; dateISO: string }[],
  heute: string,
): boolean {
  if (!mitarbeiter) return false;
  return geburtstage.some((g) => istJahrestag(g.dateISO, heute) && istGleichePerson(mitarbeiter, g.text));
}

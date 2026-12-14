/**
 * Zählung ohne personenbezogene Daten: Gespeichert werden nur Karte, Art, Herkunft und Zeitpunkt.
 * User-Agent und IP werden hier nur im Speicher ausgewertet (Bots ausfiltern, einfache Bremse) und nie gespeichert.
 */

export type EventTyp = "view" | "vcard_download" | "wallet_apple" | "wallet_google";

/** Crawler, Linkvorschauen (WhatsApp, iMessage, Slack …), Monitoring und Kommandozeilen-Clients. */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|embedly|quora|pinterest|vkshare|w3c_validator|lighthouse|headless|phantom|curl|wget|python|httpclient|okhttp|go-http|java\/|axios|node-fetch|monitor|uptime|pingdom|scan/i;

export function istBot(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.length < 10) return true;
  return BOT.test(userAgent);
}

/**
 * Einfache Bremse je Schlüssel (z. B. IP + Karte) im Speicher der Serverinstanz.
 * Auf Vercel nur je Instanz wirksam; zusätzlich begrenzt die Datenbank auf 120 Ereignisse je Karte und Minute.
 */
export function erzeugeBremse(maxJeFenster: number, fensterMs: number) {
  const zaehler = new Map<string, { n: number; bis: number }>();
  return {
    /** true = zählen erlaubt (und vermerkt), false = zu viele */
    erlaubt(schluessel: string, jetzt = Date.now()): boolean {
      const e = zaehler.get(schluessel);
      if (!e || e.bis < jetzt) {
        zaehler.set(schluessel, { n: 1, bis: jetzt + fensterMs });
      } else if (e.n >= maxJeFenster) {
        return false;
      } else {
        e.n++;
      }
      if (zaehler.size > 5000) for (const [k, v] of zaehler) if (v.bis < jetzt) zaehler.delete(k);
      return true;
    },
  };
}

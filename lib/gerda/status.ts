/** Status und Auslöser der Gerda-Wochen-Mail (1.27.0) – ohne Abhängigkeiten, auch im Browser nutzbar. */
export type VersandStatus = "laeuft" | "gesendet" | "fehler" | "keine_mail" | "leer" | "nicht_konfiguriert";
export type Ausloeser = "plan" | "manuell" | "erneut";

/** Statuszeile für Listen. */
export const STATUS_TEXT: Record<VersandStatus, string> = {
  laeuft: "läuft",
  gesendet: "gesendet",
  fehler: "Fehler",
  keine_mail: "keine E-Mail",
  leer: "leer – nicht gesendet",
  nicht_konfiguriert: "nicht konfiguriert",
};

export const AUSLOESER_TEXT: Record<Ausloeser, string> = { plan: "Zeitplan", manuell: "Jetzt senden", erneut: "Erneut senden" };

/** Fehler im Sinne des Hinweises auf der Startseite (keine_mail/leer sind gewollt, kein Fehler). */
export const istFehlerStatus = (s: string) => s === "fehler" || s === "nicht_konfiguriert";

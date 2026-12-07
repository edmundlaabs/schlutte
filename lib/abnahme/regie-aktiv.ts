/**
 * Regiebericht ein-/ausblenden (1.12.0 ausgeblendet, seit 1.18.0 wieder eingeblendet). Nur die Einstiege verschwinden: Menüpunkt, „Neuer
 * Regiebericht“ in der Begehung, Typ-Filter der Ablage, Regie-Einträge in „Für Baustelle laden“. Bestehende
 * Regieberichte bleiben über Ablage und Direktlink erreichbar und synchronisieren weiter.
 * Erneut ausblenden: hier `false` setzen (keine Migration nötig; die Übernahme aus der Mängelliste verschwindet mit).
 */
export const REGIE_AKTIV: boolean = true;

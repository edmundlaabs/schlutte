/**
 * Regiebericht ein-/ausblenden (seit 1.12.0 ausgeblendet). Nur die Einstiege verschwinden: Menüpunkt, „Neuer
 * Regiebericht“ in der Begehung, Typ-Filter der Ablage, Regie-Einträge in „Für Baustelle laden“. Bestehende
 * Regieberichte bleiben über Ablage und Direktlink erreichbar und synchronisieren weiter.
 * Wieder einschalten: hier `true` setzen (keine Migration, keine weiteren Änderungen nötig).
 */
export const REGIE_AKTIV: boolean = false;

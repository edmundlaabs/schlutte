import Link from "next/link";

export const metadata = { title: "Neues Protokoll" };

export default function NeuesProtokollPage() {
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Abnahme</span>
        <h1 className="aus-h1">Neues Protokoll</h1>
        <p className="aus-lede">
          Ein Abnahmeprotokoll entsteht aus einer Profacto-Positionsliste oder komplett von Hand (Räume, Positionen und
          Prüfpunkte entstehen dann in der Begehung). Das Anlegen braucht Internet; danach lässt sich das Protokoll auf dem Tablet offline begehen.
        </p>
      </header>
      <div className="abn-wege">
        <Link className="abn-weg-karte" href="/abnahme/import">
          <span className="abn-weg-titel">Aus Profacto-PDF</span>
          <span className="abn-weg-text">
            Positionsliste „Einfache Positionsliste“ hochladen, Räume und Prüfpunkte prüfen, Kunde und Kommission wählen.
          </span>
          <span className="abn-weg-go">PDF importieren →</span>
        </Link>
        <Link className="abn-weg-karte" href="/abnahme/neu/manuell">
          <span className="abn-weg-titel">Manuell</span>
          <span className="abn-weg-text">
            Kunde und Kommission wählen (oder ohne Kommission) und anlegen. Räume, Positionen und Prüfpunkte kommen
            danach in der Begehung dazu.
          </span>
          <span className="abn-weg-go">Protokoll erfassen →</span>
        </Link>
      </div>
    </>
  );
}

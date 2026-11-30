import "@/styles/public.css";

/** Neutrale 404: gleiche Antwort für unbekannte, deaktivierte und nicht abgeschlossene Links (keine Rückschlüsse). */
export default function PublicNichtGefunden() {
  return (
    <div className="pub">
      <main className="pub-wrap pub-leer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pub-logo" src="/brand/grabner-logo.svg" alt="Grabner Design" />
        <h1 className="pub-h1">Link ungültig oder deaktiviert</h1>
        <p>Dieser Link ist nicht mehr gültig. Bitte wenden Sie sich an Ihren Ansprechpartner bei Grabner Design.</p>
        {/* Häufigster Fall auf der Baustelle: Protokoll ist auf dem Tablet abgeschlossen, aber noch nicht hochgeladen. */}
        <p>
          Wurde das Protokoll gerade erst abgeschlossen? Dann ist es online verfügbar, sobald das Tablet es hochgeladen hat
          (dafür braucht es eine Internetverbindung). Bitte versuchen Sie es in einigen Minuten erneut.
        </p>
        <p className="pub-en">Link invalid or deactivated. Please contact your Grabner Design representative.</p>
        <p className="pub-en">
          Just completed? The record will be available online as soon as the tablet has uploaded it (an internet connection is
          required). Please try again in a few minutes.
        </p>
      </main>
    </div>
  );
}

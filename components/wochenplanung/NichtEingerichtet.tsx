/** Die Tabellen der Wochenplanung fehlen noch in der Datenbank. */
export function NichtEingerichtetHinweis() {
  return (
    <div className="aus-note is-warn" role="status">
      <div className="aus-note-body">
        <p className="aus-note-title">Noch nicht eingerichtet</p>
        <p>Die Datenbank für die Wochenplanung ist noch nicht vorbereitet.</p>
      </div>
    </div>
  );
}

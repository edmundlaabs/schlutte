/** Sofortige Rückmeldung bei der Navigation innerhalb der Abnahme, bis die Serverdaten da sind. */
export default function AbnahmeLaedt() {
  return (
    <div className="abn-laedt" role="status" aria-live="polite" aria-busy="true">
      <div className="abn-laedt-balken" />
      <p className="aus-muted">Wird geladen …</p>
    </div>
  );
}

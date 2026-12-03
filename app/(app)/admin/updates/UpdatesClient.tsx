"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mitFortschritt } from "@/lib/fortschritt";
import { formatDateTime } from "@/lib/utils";
import { punkteAlsText, punkteAusText, punkteFuer, type VersionMailInfo } from "@/lib/updates/entwurf";
import { baueUpdateMail, pruefeInhalt, type UpdateMailInhalt } from "@/lib/updates/mail";
import type { Ausgeschlossen, Empfaenger } from "@/lib/updates/empfaenger";
import type { EmpfaengerAnzeige, MailingZeile } from "@/lib/data/update-mailings";
import { empfaengerAction, erneutSendenAction, sendeAnAlleAction, testmailAction, type ActionErgebnis } from "./actions";

type Props = {
  versionen: VersionMailInfo[];
  startAuswahl: string[];
  startPunkte: string[];
  startBetreff: string;
  startEinleitung: string;
  absenderName: string;
  absenderAdresse: string | null;
  resendKonfiguriert: boolean;
  umleitung: string | null;
  eigeneEmail: string | null;
  basisUrl: string;
  empfaenger: Empfaenger[];
  ausgeschlossen: Ausgeschlossen[];
  mailings: MailingZeile[];
  tabelleFehlt: boolean;
};

const QUELLE: Record<VersionMailInfo["quelle"], { text: string; klasse: string }> = {
  mail: { text: "Mailtext", klasse: "is-ok" },
  highlights: { text: "aus „Was ist neu“", klasse: "is-info" },
  keinPunkt: { text: "nur Büro/Technik", klasse: "is-still" },
  ohneMailtext: { text: "ohne Mailtext", klasse: "is-warn" },
};

const STATUS: Record<MailingZeile["status"], string> = { laeuft: "läuft", fertig: "fertig", teilweise: "teilweise" };

export function UpdatesClient(p: Props) {
  const router = useRouter();
  const [auswahl, setAuswahl] = useState<string[]>(p.startAuswahl);
  const [betreff, setBetreff] = useState(p.startBetreff);
  const [einleitung, setEinleitung] = useState(p.startEinleitung);
  const [punkteText, setPunkteText] = useState(punkteAlsText(p.startPunkte));
  const [erzeugt, setErzeugt] = useState(punkteAlsText(p.startPunkte));
  const [vorschau, setVorschau] = useState(false);
  const [dialog, setDialog] = useState<{ mailingId: string; abgewaehlt: Set<string> } | null>(null);
  const [meldung, setMeldung] = useState<ActionErgebnis | null>(null);
  const [laeuft, startTransition] = useTransition();

  const inhalt: UpdateMailInhalt = useMemo(
    () => ({ betreff, einleitung, punkte: punkteAusText(punkteText), absenderName: p.absenderName }),
    [betreff, einleitung, punkteText, p.absenderName]
  );
  const pruefung = pruefeInhalt(inhalt);
  const sperrGrund = !p.resendKonfiguriert
    ? "RESEND_API_KEY fehlt."
    : !p.absenderAdresse
      ? "MAIL_FROM_UPDATES fehlt."
      : p.tabelleFehlt
        ? "Migration fehlt."
        : null;
  const laufend = p.mailings.some((m) => m.status === "laeuft");

  function waehle(version: string, an: boolean) {
    const neu = an ? Array.from(new Set([...auswahl, version])) : auswahl.filter((v) => v !== version);
    // Reihenfolge wie in der Liste (neueste zuerst).
    const sortiert = p.versionen.map((v) => v.version).filter((v) => neu.includes(v));
    setAuswahl(sortiert);
    const vorschlag = punkteAlsText(punkteFuer(p.versionen, sortiert));
    if (punkteText.trim() === erzeugt.trim()) {
      setPunkteText(vorschlag);
      setErzeugt(vorschlag);
    } else {
      setErzeugt(vorschlag);
    }
  }

  const punkteGeaendert = punkteText.trim() !== erzeugt.trim();

  function fuehreAus(titel: string, fn: () => Promise<ActionErgebnis>) {
    setMeldung(null);
    startTransition(async () => {
      try {
        const r = await mitFortschritt(titel, async (v) => {
          v.schritt("Mails werden übergeben …");
          return fn();
        }, { dauerMs: 8000 });
        setMeldung(r);
        router.refresh();
      } catch (e) {
        setMeldung({ ok: false, error: e instanceof Error ? e.message : "Unbekannter Fehler." });
      }
    });
  }

  const beispiel = p.empfaenger[0]?.vorname ?? "Max";
  const vorschauMail = useMemo(() => baueUpdateMail(inhalt, { vorname: beispiel, basisUrl: p.basisUrl }), [inhalt, beispiel, p.basisUrl]);

  return (
    <div className="upd-inhalt">
      {(sperrGrund || p.umleitung || laufend) && (
        <div className="upd-hinweise">
          {!p.absenderAdresse && (
            <p className="upd-hinweis is-warn" role="alert">
              <strong>Es wird nichts gesendet:</strong> Die Umgebungsvariable <code>MAIL_FROM_UPDATES</code> fehlt (z. B. „Schlutte &lt;schlutte@grabner.design&gt;“). In Vercel eintragen und neu deployen.
            </p>
          )}
          {!p.resendKonfiguriert && (
            <p className="upd-hinweis is-warn" role="alert"><strong>Es wird nichts gesendet:</strong> <code>RESEND_API_KEY</code> fehlt.</p>
          )}
          {p.tabelleFehlt && (
            <p className="upd-hinweis is-warn" role="alert">
              <strong>Migration fehlt:</strong> Bitte <code>20261206_update_mailings.sql</code> im Supabase SQL-Editor ausführen. Vorschau geht schon, Senden erst danach.
            </p>
          )}
          {p.umleitung && (
            <p className="upd-hinweis is-info">
              <strong>Testschutz aktiv:</strong> Alle Mails gehen nur an {p.umleitung} (MAIL_REDIRECT_TO), mit dem eigentlichen Empfänger im Betreff.
            </p>
          )}
          {laufend && <p className="upd-hinweis is-info">Ein Versand läuft gerade. Ein weiterer ist erst danach möglich.</p>}
        </div>
      )}

      <section className="upd-karte" aria-labelledby="upd-entwurf">
        <h2 id="upd-entwurf" className="upd-h2">Entwurf</h2>

        <fieldset className="upd-versionen">
          <legend>Versionen in dieser Mail</legend>
          <ul>
            {p.versionen.map((v) => (
              <li key={v.version}>
                <label>
                  <input type="checkbox" checked={auswahl.includes(v.version)} onChange={(e) => waehle(v.version, e.target.checked)} />
                  <span className="upd-ver mono">{v.version}</span>
                  <span className="upd-datum">{v.date}</span>
                  <span className={`upd-chip ${QUELLE[v.quelle].klasse}`}>{QUELLE[v.quelle].text}</span>
                  {v.punkte.length > 0 && <span className="upd-anzahl">{v.punkte.length} {v.punkte.length === 1 ? "Punkt" : "Punkte"}</span>}
                </label>
              </li>
            ))}
          </ul>
          <p className="upd-klein">Vorausgewählt: alle Versionen seit dem letzten Versand. Gleiche Punkte erscheinen nur einmal.</p>
        </fieldset>

        <label className="upd-feld">
          <span>Betreff</span>
          <input className="grb-input" value={betreff} onChange={(e) => setBetreff(e.target.value)} maxLength={200} />
        </label>
        <label className="upd-feld">
          <span>Einleitung (nach „Hallo Vorname,“)</span>
          <input className="grb-input" value={einleitung} onChange={(e) => setEinleitung(e.target.value)} maxLength={1000} />
        </label>
        <label className="upd-feld">
          <span>Punkte – ein Punkt je Zeile, Überschrift mit # davor (z. B. „# Abnahme“)</span>
          <textarea className="grb-input upd-punkte" value={punkteText} onChange={(e) => setPunkteText(e.target.value)} rows={Math.min(24, Math.max(5, punkteText.split("\n").length + 1))} />
        </label>
        {punkteGeaendert && (
          <p className="upd-klein">
            Punkte von Hand geändert.{" "}
            <button type="button" className="upd-textknopf" onClick={() => { setPunkteText(erzeugt); }}>
              Aus den gewählten Versionen neu füllen
            </button>
          </p>
        )}
        <p className="upd-klein">Danach in der Mail: Knopf „In der Schlutte ansehen“, „Fragen? Einfach auf diese Mail antworten.“ und dein Name ({p.absenderName}).</p>

        {pruefung && <p className="upd-klein is-warn">{pruefung}</p>}

        <div className="upd-knoepfe">
          <button type="button" className="grb-btn grb-btn-quiet" onClick={() => setVorschau(true)}>Vorschau</button>
          <button
            type="button"
            className="grb-btn grb-btn-ghost"
            disabled={laeuft || !!pruefung || !!sperrGrund || !p.eigeneEmail}
            title={!p.eigeneEmail ? "Für dich ist keine eigene E-Mail hinterlegt." : sperrGrund ?? undefined}
            onClick={() => fuehreAus("Testmail wird gesendet", () => testmailAction(inhalt))}
          >
            Testmail an mich
          </button>
          <button
            type="button"
            className="grb-btn grb-btn-primary"
            disabled={laeuft || !!pruefung || !!sperrGrund || laufend || p.empfaenger.length === 0}
            title={sperrGrund ?? undefined}
            onClick={() => setDialog({ mailingId: crypto.randomUUID(), abgewaehlt: new Set() })}
          >
            An alle senden …
          </button>
        </div>
        {p.eigeneEmail ? null : <p className="upd-klein">Testmail: Für dich ist keine eigene E-Mail-Adresse hinterlegt.</p>}
        {meldung && (
          <p className={`upd-meldung ${meldung.ok ? "is-ok" : "is-warn"}`} role="status">
            {meldung.ok ? meldung.meldung : meldung.error}
          </p>
        )}
      </section>

      <Verlauf mailings={p.mailings} tabelleFehlt={p.tabelleFehlt} gesperrt={!!sperrGrund || laeuft || laufend} onErneut={(id, n) => {
        if (!window.confirm(`Erneut senden an ${n} fehlgeschlagene ${n === 1 ? "Empfänger" : "Empfänger"}? Wer die Mail schon bekommen hat, bekommt sie nicht noch einmal.`)) return;
        fuehreAus("Update-Mail wird erneut gesendet", () => erneutSendenAction(id));
      }} />

      {vorschau && (
        <div className="upd-modal" role="dialog" aria-modal="true" aria-labelledby="upd-vorschau-titel" onMouseDown={(e) => e.target === e.currentTarget && setVorschau(false)}>
          <div className="upd-modal-karte is-breit">
            <div className="upd-modal-kopf">
              <h2 id="upd-vorschau-titel" className="upd-h2">Vorschau</h2>
              <button type="button" className="grb-btn grb-btn-quiet" onClick={() => setVorschau(false)}>Schließen</button>
            </div>
            <dl className="upd-meta">
              <dt>Von</dt><dd>{p.absenderAdresse ?? "— (MAIL_FROM_UPDATES fehlt)"}</dd>
              <dt>Antwort an</dt><dd>{p.eigeneEmail ?? "info@grabner.design"}</dd>
              <dt>Betreff</dt><dd>{vorschauMail.subject}</dd>
              <dt>Beispiel</dt><dd>Anrede mit „{beispiel}“; jeder Empfänger bekommt seinen Vornamen.</dd>
            </dl>
            <iframe className="upd-iframe" title="Mail-Vorschau" srcDoc={vorschauMail.html} sandbox="" />
          </div>
        </div>
      )}

      {dialog && (
        <Bestaetigung
          empfaenger={p.empfaenger}
          ausgeschlossen={p.ausgeschlossen}
          abgewaehlt={dialog.abgewaehlt}
          setAbgewaehlt={(s) => setDialog({ ...dialog, abgewaehlt: s })}
          absender={p.absenderAdresse ?? ""}
          antwortAn={p.eigeneEmail ?? "info@grabner.design"}
          betreff={inhalt.betreff}
          umleitung={p.umleitung}
          laeuft={laeuft}
          onAbbrechen={() => setDialog(null)}
          onSenden={() => {
            const d = dialog;
            setDialog(null);
            fuehreAus(`Update-Mail an ${p.empfaenger.length - d.abgewaehlt.size} Mitarbeiter`, () =>
              sendeAnAlleAction({ mailingId: d.mailingId, versionen: auswahl, entwurf: inhalt, abgewaehlt: Array.from(d.abgewaehlt) })
            );
          }}
        />
      )}
    </div>
  );
}

function Bestaetigung(p: {
  empfaenger: Empfaenger[];
  ausgeschlossen: Ausgeschlossen[];
  abgewaehlt: Set<string>;
  setAbgewaehlt: (s: Set<string>) => void;
  absender: string;
  antwortAn: string;
  betreff: string;
  umleitung: string | null;
  laeuft: boolean;
  onAbbrechen: () => void;
  onSenden: () => void;
}) {
  const anzahl = p.empfaenger.length - p.abgewaehlt.size;
  const toggle = (id: string) => {
    const s = new Set(p.abgewaehlt);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    p.setAbgewaehlt(s);
  };
  return (
    <div className="upd-modal" role="dialog" aria-modal="true" aria-labelledby="upd-bestaetigen-titel" onMouseDown={(e) => e.target === e.currentTarget && p.onAbbrechen()}>
      <div className="upd-modal-karte">
        <h2 id="upd-bestaetigen-titel" className="upd-h2">An {anzahl} Mitarbeiter senden?</h2>
        <dl className="upd-meta">
          <dt>Von</dt><dd>{p.absender}</dd>
          <dt>Antwort an</dt><dd>{p.antwortAn}</dd>
          <dt>Betreff</dt><dd>{p.betreff}</dd>
        </dl>
        {p.umleitung && <p className="upd-hinweis is-info">Testschutz aktiv: Alle Mails gehen an {p.umleitung}.</p>}
        <div className="upd-empf-kopf">
          <h3 className="upd-h3">Empfänger ({anzahl} von {p.empfaenger.length})</h3>
          {p.empfaenger.length > 1 && (
            <button
              type="button"
              className="grb-btn grb-btn-quiet upd-alle"
              onClick={() => p.setAbgewaehlt(anzahl === p.empfaenger.length ? new Set(p.empfaenger.map((e) => e.employeeId)) : new Set())}
            >
              {anzahl === p.empfaenger.length ? "Alle abwählen" : "Alle auswählen"}
            </button>
          )}
        </div>
        <ul className="upd-empf">
          {p.empfaenger.map((e) => (
            <li key={e.employeeId}>
              <label>
                <input type="checkbox" checked={!p.abgewaehlt.has(e.employeeId)} onChange={() => toggle(e.employeeId)} />
                <span>{e.name}</span>
                <span className="upd-mail">{e.email}</span>
              </label>
            </li>
          ))}
        </ul>
        {p.ausgeschlossen.length > 0 && (
          <>
            <h3 className="upd-h3">Ausgeschlossen ({p.ausgeschlossen.length})</h3>
            <ul className="upd-empf is-aus">
              {p.ausgeschlossen.map((a) => (
                <li key={a.employeeId}>
                  <span>{a.name}</span>
                  <span className="upd-mail">{a.email || "—"}</span>
                  <span className="upd-grund">ausgeschlossen: {a.grund}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="upd-klein">Jeder bekommt eine eigene Mail mit seinem Vornamen, ohne fremde Adressen.</p>
        <div className="upd-knoepfe">
          <button type="button" className="grb-btn grb-btn-quiet" onClick={p.onAbbrechen}>Abbrechen</button>
          <button type="button" className="grb-btn grb-btn-primary" disabled={anzahl === 0 || p.laeuft} onClick={p.onSenden}>
            Jetzt an {anzahl} senden
          </button>
        </div>
      </div>
    </div>
  );
}

function Verlauf(p: { mailings: MailingZeile[]; tabelleFehlt: boolean; gesperrt: boolean; onErneut: (id: string, n: number) => void }) {
  const [offen, setOffen] = useState<string | null>(null);
  const [zeilen, setZeilen] = useState<Record<string, EmpfaengerAnzeige[] | string>>({});

  async function oeffne(id: string) {
    if (offen === id) return setOffen(null);
    setOffen(id);
    const r = await empfaengerAction(id);
    setZeilen((z) => ({ ...z, [id]: r.ok ? r.zeilen : r.error }));
  }

  return (
    <section className="upd-karte" aria-labelledby="upd-verlauf">
      <h2 id="upd-verlauf" className="upd-h2">Verlauf</h2>
      {p.tabelleFehlt ? (
        <p className="upd-klein">Noch kein Verlauf – die Migration fehlt.</p>
      ) : p.mailings.length === 0 ? (
        <p className="upd-klein">Noch keine Update-Mail verschickt.</p>
      ) : (
        <ul className="upd-verlauf">
          {p.mailings.map((m) => {
            const det = zeilen[m.id];
            return (
              <li key={m.id} className={offen === m.id ? "is-offen" : undefined}>
                <button type="button" className="upd-verlauf-zeile" aria-expanded={offen === m.id} onClick={() => oeffne(m.id)}>
                  <span className="upd-v-datum">{formatDateTime(m.erstelltAm)}</span>
                  <span className="upd-v-betreff">{m.betreff}<small>{m.gesendetVonName ?? "—"} · {m.versionen.length ? m.versionen.join(", ") : "ohne Version"}</small></span>
                  <span className="upd-v-zahlen">
                    <span className="is-ok">{m.anzahlOk} ok</span>
                    {m.anzahlFehler > 0 && <span className="is-warn">{m.anzahlFehler} fehlgeschlagen</span>}
                  </span>
                  <span className={`upd-chip ${m.status === "fertig" ? "is-ok" : m.status === "teilweise" ? "is-warn" : "is-info"}`}>{STATUS[m.status]}</span>
                </button>
                {offen === m.id && (
                  <div className="upd-verlauf-detail">
                    {det === undefined ? (
                      <p className="upd-klein">Lädt …</p>
                    ) : typeof det === "string" ? (
                      <p className="upd-klein is-warn">{det}</p>
                    ) : (
                      <table className="upd-tabelle">
                        <thead><tr><th>Empfänger</th><th>Adresse</th><th>Status</th><th>Hinweis</th></tr></thead>
                        <tbody>
                          {det.map((z) => (
                            <tr key={z.employeeId}>
                              <td>{z.name}</td>
                              <td className="upd-mail">{z.email}</td>
                              <td><span className={`upd-chip ${z.status === "ok" ? "is-ok" : "is-warn"}`}>{z.status === "ok" ? "gesendet" : "fehlgeschlagen"}</span></td>
                              <td className="upd-klein">{z.fehler ?? (z.gesendetAm ? formatDateTime(z.gesendetAm) : "")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {m.anzahlFehler > 0 && m.status !== "laeuft" && (
                      <button type="button" className="grb-btn grb-btn-ghost" disabled={p.gesperrt} onClick={() => p.onErneut(m.id, m.anzahlFehler)}>
                        Erneut senden an Fehlgeschlagene ({m.anzahlFehler})
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WochenmailEinstellung } from "@/components/gerda/WochenmailEinstellung";
import { GerdaPersonWahl } from "@/components/gerda/GerdaPersonWahl";
import { AUSLOESER_TEXT, STATUS_TEXT, istFehlerStatus, type Ausloeser, type VersandStatus } from "@/lib/gerda/status";
import type { GerdaMailEinstellung } from "@/lib/gerda/zeitplan";
import { erneutSendenAction, jetztSendenAction, ladeGerdaMailInhaltAction } from "./actions";

export type HistorieZeile = {
  id: string;
  employeeId: string | null;
  name: string;
  email: string | null;
  zeit: string;
  slot: string;
  ausloeser: Ausloeser;
  anzahl: number;
  status: VersandStatus;
  fehler: string | null;
  umgeleitetAn: string | null;
  hatInhalt: boolean;
};

export type MitarbeiterZeile = {
  employeeId: string;
  name: string;
  email: string | null;
  aktiv: boolean;
  gerdaZugriff: boolean;
  gerdaPerson: string | null;
  vorschlag: string | null;
  einstellung: GerdaMailEinstellung;
  einstellungText: string;
  naechster: string | null;
};

const zeit = (iso: string) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const chip = (s: VersandStatus) => (s === "gesendet" ? "is-ok" : istFehlerStatus(s) ? "is-warn" : "is-info");

export function GerdaMailsClient(props: {
  startReiter: "historie" | "einstellungen";
  startStatus: string;
  historie: HistorieZeile[];
  mitarbeiter: MitarbeiterZeile[];
  personen: string[];
  absender: string | null;
  resendKonfiguriert: boolean;
  umleitung: string | null;
  letzterLauf: { slot: string; faellig: number; gesendet: number; fehler: number } | null;
}) {
  const router = useRouter();
  const [reiter, setReiter] = useState(props.startReiter);
  const [filterMa, setFilterMa] = useState("");
  const [filterStatus, setFilterStatus] = useState(props.startStatus);
  const [vorschau, setVorschau] = useState<{ zeile: HistorieZeile; betreff: string; html: string } | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; warn?: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [, starte] = useTransition();

  const zeilen = useMemo(
    () => props.historie.filter((z) => (!filterMa || z.employeeId === filterMa) && (!filterStatus || (filterStatus === "fehler" ? istFehlerStatus(z.status) : z.status === filterStatus))),
    [props.historie, filterMa, filterStatus]
  );
  const namenImVerlauf = useMemo(() => {
    const m = new Map<string, string>();
    for (const z of props.historie) if (z.employeeId) m.set(z.employeeId, z.name);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "de"));
  }, [props.historie]);

  const oeffne = (z: HistorieZeile) =>
    starte(async () => {
      if (!z.hatInhalt) return setVorschau({ zeile: z, betreff: "", html: "" });
      const r = await ladeGerdaMailInhaltAction(z.id);
      if (!r.ok) return setMeldung({ text: r.error, warn: true });
      setVorschau({ zeile: z, betreff: r.data.betreff, html: r.data.html });
    });

  const ausfuehren = (key: string, f: () => Promise<{ ok: true; data: { text: string; status: VersandStatus } } | { ok: false; error: string }>, wer: string) =>
    starte(async () => {
      setLaeuft(key);
      setMeldung(null);
      const r = await f();
      setLaeuft(null);
      if (!r.ok) return setMeldung({ text: r.error, warn: true });
      setMeldung({ text: `${wer}: ${r.data.text}`, warn: istFehlerStatus(r.data.status) });
      setVorschau(null);
      router.refresh();
    });

  const konfiguriert = Boolean(props.absender && props.resendKonfiguriert);

  return (
    <div className="upd-inhalt">
      <div className="upd-hinweise">
        {!konfiguriert && <p className="upd-hinweis is-warn">Mailversand nicht konfiguriert: {!props.absender && <code>MAIL_FROM_UPDATES</code>} {!props.resendKonfiguriert && <code>RESEND_API_KEY</code>} fehlt. Versände landen als „nicht konfiguriert“ in der Historie.</p>}
        {props.umleitung && <p className="upd-hinweis is-info">Testschutz aktiv: Alle Mails gehen an <code>{props.umleitung}</code> (MAIL_REDIRECT_TO).</p>}
        <p className="upd-hinweis is-info">
          {props.letzterLauf
            ? <>Letzter stündlicher Lauf: {zeit(props.letzterLauf.slot)} – {props.letzterLauf.faellig} fällig, {props.letzterLauf.gesendet} gesendet{props.letzterLauf.fehler ? `, ${props.letzterLauf.fehler} Fehler` : ""}.</>
            : <>Der stündliche Lauf hat noch nicht stattgefunden (Auslöser noch nicht eingeschaltet). „Jetzt senden“ funktioniert trotzdem.</>}
        </p>
        {meldung && <p className={`upd-hinweis ${meldung.warn ? "is-warn" : "is-info"}`} role="status">{meldung.text}</p>}
      </div>

      <div className="gmv-reiter" role="tablist">
        <button type="button" role="tab" aria-selected={reiter === "historie"} onClick={() => setReiter("historie")}>Historie ({props.historie.length})</button>
        <button type="button" role="tab" aria-selected={reiter === "einstellungen"} onClick={() => setReiter("einstellungen")}>Einstellungen</button>
      </div>

      {reiter === "historie" ? (
        <section className="upd-karte" aria-label="Historie">
          <div className="gmv-filter">
            <label>Mitarbeiter
              <select className="grb-input" value={filterMa} onChange={(e) => setFilterMa(e.target.value)}>
                <option value="">alle</option>
                {namenImVerlauf.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </select>
            </label>
            <label>Status
              <select className="grb-input" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="">alle</option>
                <option value="fehler">nur Fehler</option>
                {(Object.keys(STATUS_TEXT) as VersandStatus[]).map((s) => <option key={s} value={s}>{STATUS_TEXT[s]}</option>)}
              </select>
            </label>
          </div>
          {zeilen.length === 0 ? (
            <p className="upd-klein">Noch keine Mails{filterMa || filterStatus ? " für diesen Filter" : ""}.</p>
          ) : (
            <table className="upd-tabelle">
              <thead><tr><th>Zeitpunkt</th><th>Empfänger</th><th>Auslöser</th><th>Aufgaben</th><th>Status</th><th /></tr></thead>
              <tbody>
                {zeilen.map((z) => (
                  <tr key={z.id} className="gmv-zeile" onClick={() => oeffne(z)}>
                    <td>{zeit(z.zeit)}</td>
                    <td>{z.name}<br /><span className="upd-mail">{z.email ?? "keine E-Mail"}</span></td>
                    <td>{AUSLOESER_TEXT[z.ausloeser]}</td>
                    <td>{z.anzahl}</td>
                    <td>
                      <span className={`upd-chip ${chip(z.status)}`}>{STATUS_TEXT[z.status]}</span>
                      {z.fehler && z.status !== "gesendet" && <><br /><span className="upd-klein">{z.fehler}</span></>}
                      {z.umgeleitetAn && <><br /><span className="upd-klein">umgeleitet an {z.umgeleitetAn}</span></>}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {z.hatInhalt && z.status !== "laeuft" && z.status !== "leer" && (
                        <button type="button" className="grb-btn grb-btn-quiet" disabled={laeuft !== null} onClick={() => ausfuehren(`e:${z.id}`, () => erneutSendenAction(z.id), `Erneut an ${z.name}`)}>
                          {laeuft === `e:${z.id}` ? "Sendet …" : "Erneut senden"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : (
        <section className="upd-karte" aria-label="Einstellungen aller Mitarbeiter">
          <p className="upd-klein">Die Wochen-Mail bekommen aktive Mitarbeiter mit Gerda-Person, Gerda-Zugriff und E-Mail. Die Gerda-Person ordnest du einmal zu; ein Vorschlag gilt erst nach „Zuordnen“.</p>
          {props.mitarbeiter.map((m) => {
            const warn = [!m.aktiv && "inaktiv", !m.gerdaZugriff && "kein Gerda-Zugriff", !m.email && "keine E-Mail", !m.gerdaPerson && "keine Gerda-Person"].filter(Boolean) as string[];
            return (
              <div key={m.employeeId} className="gmv-ma">
                <div className="gmv-ma-kopf">
                  <strong>{m.name}</strong>
                  <span className="upd-mail">{m.email ?? "—"}</span>
                  {warn.map((w) => <span key={w} className="upd-chip is-warn">{w}</span>)}
                  {m.gerdaPerson && <span className="upd-klein">{m.einstellungText}{m.naechster ? ` · nächster Versand ${m.naechster}` : ""}</span>}
                </div>
                <GerdaPersonWahl employeeId={m.employeeId} aktuell={m.gerdaPerson} vorschlag={m.vorschlag} personen={props.personen} />
                {m.gerdaPerson && (
                  <>
                    <WochenmailEinstellung employeeId={m.employeeId} start={m.einstellung} naechster={m.naechster} kompakt />
                    <div className="upd-knoepfe">
                      <button type="button" className="grb-btn grb-btn-ghost" disabled={laeuft !== null || !m.gerdaZugriff}
                        onClick={() => ausfuehren(`j:${m.employeeId}`, () => jetztSendenAction(m.employeeId), m.name)}>
                        {laeuft === `j:${m.employeeId}` ? "Sendet …" : "Jetzt senden"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </section>
      )}

      {vorschau && (
        <div className="upd-modal" role="dialog" aria-modal="true" aria-labelledby="gmv-vorschau-titel" onMouseDown={(e) => e.target === e.currentTarget && setVorschau(null)}>
          <div className="upd-modal-karte is-breit">
            <div className="upd-modal-kopf">
              <h2 id="gmv-vorschau-titel" className="upd-h2">{vorschau.betreff || "Ohne Inhalt"}</h2>
              <button type="button" className="grb-btn grb-btn-quiet" onClick={() => setVorschau(null)}>Schließen</button>
            </div>
            <dl className="upd-meta">
              <dt>An</dt><dd>{vorschau.zeile.name} · {vorschau.zeile.email ?? "keine E-Mail"}</dd>
              <dt>Zeitpunkt</dt><dd>{zeit(vorschau.zeile.zeit)} · {AUSLOESER_TEXT[vorschau.zeile.ausloeser]}</dd>
              <dt>Status</dt><dd>{STATUS_TEXT[vorschau.zeile.status]}{vorschau.zeile.fehler ? ` – ${vorschau.zeile.fehler}` : ""}</dd>
            </dl>
            {vorschau.html ? <iframe className="upd-iframe" title="Mail-Vorschau" srcDoc={vorschau.html} sandbox="" /> : <p className="upd-klein">Für diese Zeile ist kein Inhalt gespeichert.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

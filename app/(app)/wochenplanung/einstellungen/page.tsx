import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AktionsForm } from "@/components/urlaub/AktionsForm";
import { ArbeitszeitForm } from "@/components/wochenplanung/ArbeitszeitForm";
import { NichtEingerichtetHinweis } from "@/components/wochenplanung/NichtEingerichtet";
import { SatzLoeschen } from "@/components/wochenplanung/SatzLoeschen";
import { StufenMatrix } from "@/components/wochenplanung/StufenMatrix";
import * as db from "@/lib/data/wochenplanung";
import { saetze, stundenText, WOCHENTAGE_KURZ } from "@/lib/wochenplanung/arbeitszeit";
import { planRecht } from "@/lib/wochenplanung/auth";
import { NichtEingerichtet } from "@/lib/wochenplanung/fehler";
import * as R from "@/lib/wochenplanung/rechte";
import { PLANUNGSROLLEN, ROLLEN_TEXT, type Arbeitsgang, type Kostenstelle, type Qualifikation, type Ressource } from "@/lib/wochenplanung/typen";
import {
  arbeitsgangSpeichern, kostenstelleSpeichern, personSpeichern, qualifikationSpeichern, ressourceSpeichern, rolleSpeichern,
} from "./actions";

export const metadata: Metadata = { title: "Einstellungen" };

const datumText = (d: string) => d.split("-").reverse().join(".");

async function lade() {
  const recht = await planRecht();
  if (!R.siehtEinstellungen(recht)) return { recht, daten: null };
  const plan = R.siehtPlanEinstellungen(recht);
  const [personen, zeiten, kostenstellen, arbeitsgaenge, ressourcen, quali] = await Promise.all([
    db.ladePersonen(),
    db.ladeArbeitszeiten(),
    plan ? db.ladeKostenstellen() : [],
    plan ? db.ladeArbeitsgaenge() : [],
    plan ? db.ladeRessourcen() : [],
    plan ? db.ladeQualifikationen() : { liste: [], stufen: [] },
  ]);
  return { recht, daten: { personen, zeiten, kostenstellen, arbeitsgaenge, ressourcen, quali } };
}

function Abschnitt({ titel, hinweis, children }: { titel: string; hinweis?: string; children: ReactNode }) {
  return (
    <section className="aus-section">
      <div className="aus-section-head"><h2 className="aus-h2">{titel}</h2></div>
      {hinweis && <p>{hinweis}</p>}
      {children}
    </section>
  );
}

/** Zeile zum Aufklappen: geschlossen nur lesen, offen bearbeiten. */
function Eintrag({ titel, meta, aktiv = true, bearbeitbar, children }: { titel: string; meta?: ReactNode; aktiv?: boolean; bearbeitbar: boolean; children: ReactNode }) {
  const kopf = (
    <>
      <span className="urlaub-zeile-titel">{titel}{!aktiv && " (inaktiv)"}</span>
      {meta && <span className="urlaub-zeile-meta"> · {meta}</span>}
    </>
  );
  if (!bearbeitbar) return <div className="urlaub-zeile"><div>{kopf}</div></div>;
  return (
    <details className="urlaub-zeile">
      <summary style={{ cursor: "pointer", padding: "10px 0" }}>{kopf}</summary>
      {children}
    </details>
  );
}

function Haken({ name, text, an }: { name: string; text: string; an: boolean }) {
  return <label className="aus-check"><input type="checkbox" name={name} defaultChecked={an} />{text}</label>;
}

function Feld({ text, children }: { text: string; children: ReactNode }) {
  return <label className="aus-field"><span className="aus-label">{text}</span>{children}</label>;
}

function KostenstelleForm({ k }: { k?: Kostenstelle }) {
  return (
    <AktionsForm action={kostenstelleSpeichern} label={k ? "Speichern" : "Anlegen"} zuruecksetzen={!k}>
      <input type="hidden" name="id" value={k?.id ?? ""} />
      <Feld text="Nummer aus Profacto"><input name="nummer" className="aus-input" inputMode="numeric" defaultValue={k?.nummer} required /></Feld>
      <Feld text="Bezeichnung"><input name="bezeichnung" className="aus-input" defaultValue={k?.bezeichnung ?? ""} /></Feld>
      <Haken name="aktiv" text="aktiv" an={k?.aktiv ?? true} />
    </AktionsForm>
  );
}

function ArbeitsgangForm({ a, kostenstellen, liste }: { a?: Arbeitsgang; kostenstellen: Kostenstelle[]; liste: Qualifikation[] }) {
  const quali = liste.map((q) => <option key={q.id} value={q.id}>{q.name}</option>);
  return (
    <AktionsForm action={arbeitsgangSpeichern} label={a ? "Speichern" : "Anlegen"} zuruecksetzen={!a}>
      <input type="hidden" name="id" value={a?.id ?? ""} />
      <Feld text="Name"><input name="name" className="aus-input" defaultValue={a?.name} required /></Feld>
      <Feld text="Kostenstelle">
        <select name="kostenstelleId" className="aus-select" defaultValue={a?.kostenstelleId ?? ""}>
          <option value="">keine</option>
          {kostenstellen.map((k) => <option key={k.id} value={k.id}>{k.nummer}{k.bezeichnung ? ` ${k.bezeichnung}` : ""}</option>)}
        </select>
      </Feld>
      <Feld text="Qualifikation"><select name="qualifikationId" className="aus-select" defaultValue={a?.qualifikationId ?? ""}><option value="">keine</option>{quali}</select></Feld>
      <Feld text="Bei komplexer Arbeit"><select name="qualifikationKomplexId" className="aus-select" defaultValue={a?.qualifikationKomplexId ?? ""}><option value="">keine</option>{quali}</select></Feld>
      <Haken name="bestaetigt" text="Kostenstelle bestätigt" an={a?.zuordnungBestaetigt ?? false} />
      <Haken name="aktiv" text="aktiv" an={a?.aktiv ?? true} />
    </AktionsForm>
  );
}

function RessourceForm({ r }: { r?: Ressource }) {
  return (
    <AktionsForm action={ressourceSpeichern} label={r ? "Speichern" : "Anlegen"} zuruecksetzen={!r}>
      <input type="hidden" name="id" value={r?.id ?? ""} />
      <Feld text="Name"><input name="name" className="aus-input" defaultValue={r?.name} required /></Feld>
      <Feld text="Art"><select name="art" className="aus-select" defaultValue={r?.art ?? "maschine"}><option value="maschine">Maschine</option><option value="fahrzeug">Fahrzeug</option></select></Feld>
      <Feld text="Werk"><select name="werk" className="aus-select" defaultValue={r?.werk ?? ""}><option value="">ohne festes Werk</option><option value="1">Werk 1</option><option value="2">Werk 2</option></select></Feld>
      <Haken name="aktiv" text="aktiv" an={r?.aktiv ?? true} />
    </AktionsForm>
  );
}

function QualifikationForm({ q }: { q?: Qualifikation }) {
  return (
    <AktionsForm action={qualifikationSpeichern} label={q ? "Speichern" : "Anlegen"} zuruecksetzen={!q}>
      <input type="hidden" name="id" value={q?.id ?? ""} />
      <Feld text="Name"><input name="name" className="aus-input" defaultValue={q?.name} required /></Feld>
      <Haken name="aktiv" text="aktiv" an={q?.aktiv ?? true} />
    </AktionsForm>
  );
}

export default async function EinstellungenPage() {
  let geladen: Awaited<ReturnType<typeof lade>> | null = null;
  try {
    geladen = await lade();
  } catch (e) {
    if (!(e instanceof NichtEingerichtet)) throw e;
  }
  if (geladen && !geladen.daten) redirect("/wochenplanung");

  const kopf = (
    <header className="aus-head">
      <Link href="/wochenplanung" className="aus-back">Wochenplanung</Link>
      <h1 className="aus-h1">Einstellungen</h1>
    </header>
  );
  if (!geladen?.daten) return <>{kopf}<NichtEingerichtetHinweis /></>;

  const { recht, daten } = geladen;
  const { personen, zeiten, kostenstellen, arbeitsgaenge, ressourcen, quali } = daten;
  const admin = R.darfRollenVergeben(recht);
  const zeitenAendern = R.darfArbeitszeitenAendern(recht);
  const aendern = R.darfEinstellungenAendern(recht);
  const sehen = R.siehtPlanEinstellungen(recht);
  const namen = new Map(personen.map((p) => [p.id, p.name]));
  const ks = new Map(kostenstellen.map((k) => [k.id, k]));
  const qualiName = new Map(quali.liste.map((q) => [q.id, q.name]));
  const eingeplant = personen.filter((p) => p.eingeplant);
  const alleSaetze = saetze(zeiten);
  const standard = alleSaetze.filter((s) => s.employeeId === null).at(-1)?.tage ?? [];
  // Wer selbst nicht mehr aktiv ist, taucht mit seinem Satz weiter auf, aber ohne Namen aus der Liste.
  const satzName = (id: string | null) => (id === null ? "Alle ohne eigene Arbeitszeit" : namen.get(id) ?? "Inaktive Person");

  return (
    <>
      {kopf}

      <Abschnitt titel="Rollen" hinweis={admin ? "Die Planungsrolle gilt zusätzlich zur Freischaltung „Wochenplanung“ in der Mitarbeiterverwaltung." : "Rollen vergeben CEO und Administratoren."}>
        <div>
          {personen.filter((p) => admin || p.rolle).map((p) => (
            <Eintrag key={p.id} titel={p.name} meta={p.rolle ? ROLLEN_TEXT[p.rolle] : "keine Rolle"} bearbeitbar={admin}>
              <AktionsForm action={rolleSpeichern} label="Speichern" zuruecksetzen={false}>
                <input type="hidden" name="employeeId" value={p.id} />
                <Feld text="Rolle">
                  <select name="rolle" className="aus-select" defaultValue={p.rolle ?? ""}>
                    <option value="">keine Rolle</option>
                    {PLANUNGSROLLEN.map((r) => <option key={r} value={r}>{ROLLEN_TEXT[r]}</option>)}
                  </select>
                </Feld>
              </AktionsForm>
            </Eintrag>
          ))}
        </div>
      </Abschnitt>

      <Abschnitt titel="Arbeitszeiten" hinweis={zeitenAendern ? "Eine neue Arbeitszeit gilt ab ihrem Datum und ersetzt die ganze Woche. Tage ohne Beginn und Ende sind frei." : "Arbeitszeiten ändern CEO und Administratoren."}>
        <div>
          {alleSaetze.length === 0 && <p>Noch keine Arbeitszeiten.</p>}
          {alleSaetze.map((s) => (
            <div key={`${s.employeeId}|${s.gueltigAb}`} className="urlaub-zeile">
              <div className="urlaub-zeile-kopf">
                <div>
                  <div className="urlaub-zeile-titel">{satzName(s.employeeId)}, ab {datumText(s.gueltigAb)}</div>
                  <div className="urlaub-zeile-meta">
                    {s.tage.map((t) => (
                      <div key={t.wochentag}>
                        {WOCHENTAGE_KURZ[t.wochentag - 1]} {t.von} bis {t.bis}{t.pauseMin > 0 ? `, Pause ${t.pauseMin} Min. ab ${t.pauseAb}` : ""}, {stundenText(t.nettoMin)}
                      </div>
                    ))}
                    <div>Woche: {stundenText(s.tage.reduce((n, t) => n + t.nettoMin, 0))}</div>
                  </div>
                </div>
                {zeitenAendern && (
                  <SatzLoeschen employeeId={s.employeeId} gueltigAb={s.gueltigAb} text={`Arbeitszeit „${satzName(s.employeeId)}“ ab ${datumText(s.gueltigAb)} löschen?`} />
                )}
              </div>
            </div>
          ))}
        </div>
        {zeitenAendern && <ArbeitszeitForm personen={personen.map(({ id, name }) => ({ id, name }))} vorlage={standard} />}
      </Abschnitt>

      {sehen && (
        <>
          <Abschnitt titel="Personen in der Planung">
            <div>
              {personen.filter((p) => aendern || p.eingeplant).map((p) => (
                <Eintrag key={p.id} titel={p.name} bearbeitbar={aendern}
                  meta={p.eingeplant ? (p.nurNotfall ? "eingeplant, Produktion nur im Notfall" : "eingeplant") : "nicht eingeplant"}>
                  <AktionsForm action={personSpeichern} label="Speichern" zuruecksetzen={false}>
                    <input type="hidden" name="employeeId" value={p.id} />
                    <Haken name="eingeplant" text="wird eingeplant" an={p.eingeplant} />
                    <Haken name="nurNotfall" text="Produktion nur im Notfall" an={p.nurNotfall} />
                  </AktionsForm>
                </Eintrag>
              ))}
              {!aendern && eingeplant.length === 0 && <p>Noch niemand eingeplant.</p>}
            </div>
          </Abschnitt>

          <Abschnitt titel="Arbeitsgänge">
            <div>
              {arbeitsgaenge.length === 0 && <p>Noch keine Arbeitsgänge.</p>}
              {arbeitsgaenge.map((a) => {
                const k = a.kostenstelleId ? ks.get(a.kostenstelleId) : undefined;
                const q = [a.qualifikationId, a.qualifikationKomplexId].filter((x): x is string => !!x).map((x) => qualiName.get(x)).join(", komplex: ");
                return (
                  <Eintrag key={a.id} titel={a.name} aktiv={a.aktiv} bearbeitbar={aendern}
                    meta={`${k ? `Kostenstelle ${k.nummer}` : "keine Kostenstelle"}${a.zuordnungBestaetigt ? "" : " (nicht bestätigt)"}${q ? ` · ${q}` : ""}`}>
                    <ArbeitsgangForm a={a} kostenstellen={kostenstellen} liste={quali.liste} />
                  </Eintrag>
                );
              })}
            </div>
            {aendern && <Eintrag titel="Arbeitsgang anlegen" bearbeitbar><ArbeitsgangForm kostenstellen={kostenstellen} liste={quali.liste} /></Eintrag>}
          </Abschnitt>

          <Abschnitt titel="Kostenstellen" hinweis="Nummern kommen unverändert aus Profacto.">
            <div>
              {kostenstellen.length === 0 && <p>Noch keine Kostenstellen.</p>}
              {kostenstellen.map((k) => (
                <Eintrag key={k.id} titel={k.nummer} meta={k.bezeichnung} aktiv={k.aktiv} bearbeitbar={aendern}><KostenstelleForm k={k} /></Eintrag>
              ))}
            </div>
            {aendern && <Eintrag titel="Kostenstelle anlegen" bearbeitbar><KostenstelleForm /></Eintrag>}
          </Abschnitt>

          <Abschnitt titel="Maschinen und Fahrzeuge">
            <div>
              {ressourcen.length === 0 && <p>Noch keine Maschinen.</p>}
              {ressourcen.map((r) => (
                <Eintrag key={r.id} titel={r.name} aktiv={r.aktiv} bearbeitbar={aendern}
                  meta={`${r.art === "maschine" ? "Maschine" : "Fahrzeug"}, ${r.werk ? `Werk ${r.werk}` : "ohne festes Werk"}`}><RessourceForm r={r} /></Eintrag>
              ))}
            </div>
            {aendern && <Eintrag titel="Maschine oder Fahrzeug anlegen" bearbeitbar><RessourceForm /></Eintrag>}
          </Abschnitt>

          <Abschnitt titel="Qualifikationen" hinweis="Das Team sieht diesen Abschnitt nicht.">
            {quali.liste.length === 0 ? <p>Noch keine Qualifikationen.</p> : eingeplant.length === 0 ? <p>Noch niemand eingeplant.</p> : (
              <StufenMatrix personen={eingeplant.map(({ id, name }) => ({ id, name }))} liste={quali.liste.filter((q) => q.aktiv)} stufen={quali.stufen} bearbeitbar={aendern} />
            )}
            {aendern && (
              <div>
                {quali.liste.map((q) => <Eintrag key={q.id} titel={q.name} aktiv={q.aktiv} bearbeitbar><QualifikationForm q={q} /></Eintrag>)}
                <Eintrag titel="Qualifikation anlegen" bearbeitbar><QualifikationForm /></Eintrag>
              </div>
            )}
          </Abschnitt>
        </>
      )}
    </>
  );
}

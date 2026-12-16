"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FolieAnsicht } from "@/components/news/FolieInhalt";
import { BeastSlider } from "@/components/onboarding/BeastSlider";
import { FolieSymbol } from "@/components/onboarding/FolieSymbol";
import { motivFuer } from "@/lib/onboarding/motiv";
import { folieInSprache, kapitelInSprache, textInSprache, type Sprache } from "@/lib/onboarding/englisch";
import { OBERFLAECHE, SpracheKontext, leseSprache, merkeSprache, useOberflaeche } from "@/components/onboarding/sprache";
import type { MotivArt } from "@/lib/onboarding/motiv";
import { PhilosophieAnsicht, Zeitstrahl } from "@/components/onboarding/Philosophie";
import { SpiritIntro } from "@/components/onboarding/SpiritIntro";
import type { AbschlussFolie, BestaetigungFolie, DosDontsFolie, OnboardingFolie } from "@/lib/onboarding/typen";
import "@/styles/news-praesentation.css";
import "@/styles/onboarding.css";

export type ViewerKapitel = { titel: string; folien: OnboardingFolie[] };
type Ergebnis = { ok: boolean; fehler?: string };

type Props = {
  kapitel: ViewerKapitel[];
  /** „pflicht“: Durchlauf mit Bestätigung und Abschluss, Zwischenstand im Gerät. „ansehen“: Konto, schließbar. */
  modus: "pflicht" | "ansehen";
  /** Überschrift im Kopf (nur „ansehen“). */
  titel?: string;
  /** Startfolie (flach gezählt), z. B. Kapitel 3 nach bereits bestätigten Regeln. */
  startIndex?: number;
  /** Regeln wurden schon bestätigt (Weiter nach der Bestätigungsfolie frei). */
  bereitsBestaetigt?: boolean;
  onBestaetigen?: () => Promise<Ergebnis>;
  onAbschluss?: () => Promise<Ergebnis>;
  onSchliessen?: () => void;
  /** localStorage-Schlüssel für den Zwischenstand (nur „pflicht“). */
  speicherSchluessel?: string;
  /** Vorname für den Willkommensbildschirm vor dem Intro („Herzlich Willkommen, …“). Ohne: kein Willkommen. */
  begruessung?: string;
};

const nieAbonnieren = () => () => {};

/** Raketenstart nach „Beast Mode On“: erst rumpeln, dann in die Tiefe. Dauer in ms. */
const START_RUMPELN = 1100;
const START_WEG = 1400;

/** Erst im Browser rendern (localStorage, Portal); serverseitig ein ruhiger Platzhalter. */
export function OnboardingViewer(props: Props) {
  const imBrowser = useSyncExternalStore(nieAbonnieren, () => true, () => false);
  if (!imBrowser) return props.modus === "pflicht" ? <div className="np-root ob-root" aria-busy="true" /> : null;
  const inhalt = <ViewerInnen {...props} />;
  return props.modus === "ansehen" ? createPortal(inhalt, document.body) : inhalt;
}

function leseStand(schluessel: string | undefined, gesamt: number): number | null {
  if (!schluessel) return null;
  try {
    const roh = window.localStorage.getItem(schluessel);
    if (!roh) return null;
    const stand = JSON.parse(roh) as { i?: unknown; n?: unknown };
    // Anderer Folienumfang (z. B. Bereiche geändert) → von vorn
    if (typeof stand.i !== "number" || stand.n !== gesamt) return null;
    return Math.max(0, Math.min(gesamt - 1, Math.floor(stand.i)));
  } catch {
    return null;
  }
}

function schreibeStand(schluessel: string | undefined, i: number, gesamt: number) {
  if (!schluessel) return;
  try {
    window.localStorage.setItem(schluessel, JSON.stringify({ i, n: gesamt }));
  } catch {
    /* Speicher nicht verfügbar – dann beim nächsten Mal von vorn */
  }
}

export function loescheStand(schluessel: string | undefined) {
  if (!schluessel) return;
  try {
    window.localStorage.removeItem(schluessel);
  } catch {
    /* egal */
  }
}

function ViewerInnen({
  kapitel,
  modus,
  titel,
  startIndex = 0,
  bereitsBestaetigt = false,
  onBestaetigen,
  onAbschluss,
  onSchliessen,
  speicherSchluessel,
  begruessung,
}: Props) {
  const flach = useMemo(
    () => kapitel.flatMap((k, ki) => k.folien.map((folie, fi) => ({ folie, ki, fi }))),
    [kapitel]
  );
  const gesamt = flach.length;
  const bestaetigungsIndex = flach.findIndex((x) => x.folie.art === "bestaetigung");

  const [bestaetigt, setBestaetigt] = useState(bereitsBestaetigt);
  const [index, setIndex] = useState(() => {
    const gespeichert = modus === "pflicht" ? leseStand(speicherSchluessel, gesamt) : null;
    let i = Math.max(startIndex, gespeichert ?? 0);
    // Ohne Bestätigung nie hinter die Bestätigungsfolie springen
    if (!bereitsBestaetigt && bestaetigungsIndex >= 0) i = Math.min(i, bestaetigungsIndex);
    return Math.max(0, Math.min(gesamt - 1, i));
  });

  // Sprache: auf dem Willkommensbildschirm wählbar, im Gerät gemerkt (gilt auch für Abschnitte im Konto)
  const [sprache, setSprache] = useState<Sprache>(() => leseSprache());
  const waehleSprache = useCallback((s: Sprache) => {
    setSprache(s);
    merkeSprache(s);
  }, []);
  const t = OBERFLAECHE[sprache];
  const kapitelAnzeige = useMemo(() => kapitelInSprache(kapitel, sprache), [kapitel, sprache]);
  // Willkommen nur am Anfang (nicht nach gespeichertem Zwischenstand)
  const [willkommen, setWillkommen] = useState(() => !!begruessung && index === 0);
  const maxIndex = !bestaetigt && bestaetigungsIndex >= 0 ? bestaetigungsIndex : gesamt - 1;
  const [phase, setPhase] = useState<"ruhe" | "rumpeln" | "weg">("ruhe");
  const startTimer = useRef<number[]>([]);
  const naechsteFolie = useCallback(() => setIndex((i) => Math.min(maxIndex, i + 1)), [maxIndex]);
  // Intro mit Schieber: „Weiter“ (Pfeiltaste, Wischen) zündet ebenfalls den Start
  const introMitStart = flach[index]?.folie.art === "spirit" && index < maxIndex;
  const startLaeuft = useRef(false);
  const abheben = useCallback(() => {
    // Ref statt State: zwei Auslöser im selben Ereignis (Taste + Knopf) dürfen nicht doppelt weiterschalten
    if (startLaeuft.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      naechsteFolie();
      return;
    }
    startLaeuft.current = true;
    setPhase("rumpeln");
    startTimer.current = [
      window.setTimeout(() => setPhase("weg"), START_RUMPELN),
      window.setTimeout(() => {
        startLaeuft.current = false;
        setPhase("ruhe");
        naechsteFolie();
      }, START_RUMPELN + START_WEG),
    ];
  }, [naechsteFolie]);
  useEffect(() => () => startTimer.current.forEach((t) => window.clearTimeout(t)), []);
  // Je weiter der Schieber, desto stärker wackelt alles (CSS-Variable, ohne Neu-Rendern)
  const setzeZug = useCallback((anteil: number) => {
    rootRef.current?.style.setProperty("--ob-zug", anteil.toFixed(3));
  }, []);
  // Schieber mittig zwischen Werte-Zeile und Unterkante: Höhe des freien Streifens messen
  useEffect(() => {
    const root = rootRef.current;
    if (!introMitStart || !root) return;
    const messen = () => {
      const werte = root.querySelector(".sp-werte");
      if (!werte) return;
      const frei = root.getBoundingClientRect().bottom - werte.getBoundingClientRect().bottom;
      root.style.setProperty("--ob-start-frei", `${Math.max(76, Math.round(frei))}px`);
    };
    messen();
    const ro = new ResizeObserver(messen);
    ro.observe(root);
    const copy = root.querySelector(".sp-copy");
    if (copy) ro.observe(copy);
    return () => ro.disconnect();
  }, [introMitStart, willkommen]);
  const weiter = useCallback(() => (introMitStart ? abheben() : naechsteFolie()), [introMitStart, abheben, naechsteFolie]);
  const zurueck = useCallback(() => {
    if (phase === "ruhe") setIndex((i) => Math.max(0, i - 1));
  }, [phase]);

  const rootRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  // Zwischenstand merken
  useEffect(() => {
    if (modus === "pflicht") schreibeStand(speicherSchluessel, index, gesamt);
  }, [index, gesamt, modus, speicherSchluessel]);

  // Neue Folie: oben beginnen. Ging der Fokus mit der alten Folie verloren, auf die neue Überschrift setzen.
  useEffect(() => {
    const root = rootRef.current;
    const buehne = root?.querySelector<HTMLElement>(".np-buehne");
    buehne?.scrollTo({ top: 0 });
    const aktiv = document.activeElement;
    if (root && (!aktiv || aktiv === document.body || !root.contains(aktiv))) {
      const h2 = buehne?.querySelector<HTMLElement>("h2");
      if (h2) {
        h2.setAttribute("tabindex", "-1");
        h2.focus({ preventScroll: true });
      }
    }
  }, [index]);

  // Tastatur: ← → (und Esc zum Schließen im Konto)
  useEffect(() => {
    if (willkommen) return;
    const onKey = (event: KeyboardEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (ziel && (ziel.tagName === "INPUT" || ziel.tagName === "TEXTAREA")) return;
      if (event.key === "Escape" && modus === "ansehen") {
        event.stopPropagation();
        onSchliessen?.();
      } else if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        weiter();
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        zurueck();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [modus, onSchliessen, weiter, zurueck, willkommen]);

  // Im Konto: Hintergrund nicht scrollen, Fokus danach zurück
  useEffect(() => {
    if (modus !== "ansehen") return;
    const vorher = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      vorher?.focus?.();
    };
  }, [modus]);

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) weiter();
    else zurueck();
  };

  if (gesamt === 0) return null;
  if (willkommen && begruessung)
    return (
      <SpracheKontext.Provider value={sprache}>
        <Willkommen
          name={begruessung}
          modus={modus}
          sprache={sprache}
          onSprache={waehleSprache}
          onWeiter={() => setWillkommen(false)}
          onSchliessen={onSchliessen}
        />
      </SpracheKontext.Provider>
    );
  const aktuell = flach[index];
  // Inhalt in der gewählten Sprache; Struktur und Motiv-Auswahl bleiben am deutschen Original
  const anzeige = folieInSprache(aktuell.folie, sprache);
  const k = kapitelAnzeige[aktuell.ki];
  const istLetzte = index === gesamt - 1;
  const weiterGesperrt = index >= maxIndex && !istLetzte;
  // Zeitstrahl: die Philosophie-Folien des aktuellen Kapitels mit ihrer flachen Position
  const stationen =
    aktuell.folie.art === "philosophie"
      ? flach.flatMap((x, i) => {
          if (x.ki !== aktuell.ki || x.folie.art !== "philosophie") return [];
          const f = folieInSprache(x.folie, sprache);
          return f.art === "philosophie" ? [{ kurz: f.kurz, index: i }] : [];
        })
      : [];
  const kopfTitel =
    modus === "pflicht" || kapitel.length > 1
      ? t.kapitel(aktuell.ki + 1, kapitel.length, k.titel)
      : (titel ? textInSprache(titel, sprache) : k.titel);

  return (
    <SpracheKontext.Provider value={sprache}>
    <div
      ref={rootRef}
      lang={sprache}
      className={`np-root ob-root is-dunkel${aktuell.folie.art === "spirit" || aktuell.folie.art === "philosophie" ? "" : " is-animiert"}${introMitStart ? " is-intro" : ""}${phase !== "ruhe" ? ` is-start is-${phase}` : ""}`}
      role={modus === "ansehen" ? "dialog" : "main"}
      aria-modal={modus === "ansehen" ? true : undefined}
      aria-label={titel ? textInSprache(titel, sprache) : "Onboarding"}
    >
      <div className="np-kopf">
        <div className="ob-kopf-text">
          <span className="ob-kapitel">{kopfTitel}</span>
          <span className="ob-folie-nr" aria-live="polite">
            {t.folie(aktuell.fi + 1, k.folien.length)}
          </span>
        </div>
        {modus === "ansehen" && (
          <button type="button" className="np-close" aria-label={t.schliessen} onClick={onSchliessen}>
            ×
          </button>
        )}
      </div>
      <div className="ob-fortschritt" aria-hidden="true">
        {kapitel.map((kap, ki) => {
          const anteil = ki < aktuell.ki ? 1 : ki > aktuell.ki ? 0 : (aktuell.fi + 1) / kap.folien.length;
          return (
            <div key={ki} className="ob-fortschritt-teil">
              <span style={{ width: `${anteil * 100}%` }} />
            </div>
          );
        })}
      </div>
      <div
        className="np-buehne"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (start.current = null)}
      >
        {stationen.length > 0 ? (
          // Zeitstrahl bleibt über die vier Folien stehen, nur der Inhalt wechselt
          <div className="ob-philo">
            <Zeitstrahl
              stationen={stationen}
              aktiv={stationen.findIndex((s) => s.index === index)}
              onWaehle={(i) => setIndex(Math.min(maxIndex, i))}
            />
            {anzeige.art === "philosophie" && (
              <PhilosophieAnsicht key={index} folie={anzeige} nummer={stationen.findIndex((s) => s.index === index) + 1} />
            )}
          </div>
        ) : (
          <FolieInhalt
            key={`${index}-${sprache}`}
            folie={anzeige}
            motiv={motivFuer(aktuell.folie)}
            bestaetigt={bestaetigt}
            onBestaetigen={async () => {
              const r = (await onBestaetigen?.()) ?? { ok: false, fehler: t.bestaetigenNicht };
              if (r.ok) {
                setBestaetigt(true);
                setIndex((i) => Math.min(gesamt - 1, i + 1));
              }
              return r;
            }}
            onAbschluss={async () => {
              const r = (await onAbschluss?.()) ?? { ok: true };
              if (r.ok) loescheStand(speicherSchluessel);
              return r;
            }}
          />
        )}
      </div>
      {introMitStart ? (
        // Keine Leiste: der Schieber steht frei auf der Bühne, mittig zwischen Werte-Zeile und Unterkante
        <div className="np-fuss ob-fuss-start">
          <BeastSlider label="Beast Mode On" anLabel={t.beastAn} hinweis={t.beastHinweis} gestartet={phase !== "ruhe"} onStart={abheben} onZug={setzeZug} />
        </div>
      ) : (
      <div className="np-fuss">
        <button type="button" className="np-nav" onClick={zurueck} disabled={index === 0} aria-label={t.vorherige}>
          ← <span className="ob-nav-text">{t.zurueck}</span>
        </button>
        {istLetzte ? (
          modus === "ansehen" ? (
            <button type="button" className="np-nav np-nav-haupt" onClick={onSchliessen}>
              {t.fertig}
            </button>
          ) : (
            <span />
          )
        ) : (
          <button
            type="button"
            className="np-nav np-nav-haupt"
            onClick={weiter}
            disabled={weiterGesperrt}
            aria-label={weiterGesperrt ? t.weiterGesperrt : t.naechste}
          >
            {t.weiter} →
          </button>
        )}
      </div>
      )}
    </div>
    </SpracheKontext.Provider>
  );
}

function FolieInhalt({
  folie,
  motiv,
  bestaetigt,
  onBestaetigen,
  onAbschluss,
}: {
  folie: OnboardingFolie;
  motiv: MotivArt;
  bestaetigt: boolean;
  onBestaetigen: () => Promise<Ergebnis>;
  onAbschluss: () => Promise<Ergebnis>;
}) {
  switch (folie.art) {
    case "spirit":
      return (
        <section className="ob-spirit" aria-label={`${folie.titel} – Intro`}>
          <SpiritIntro eyebrow={folie.eyebrow} titel={folie.titel} werte={folie.werte} />
        </section>
      );
    case "philosophie":
      return <PhilosophieAnsicht folie={folie} nummer={1} />;
    case "dos-donts":
      return <MitSymbol folie={folie} motiv={motiv}><DosDontsAnsicht folie={folie} /></MitSymbol>;
    case "bestaetigung":
      return (
        <MitSymbol folie={folie} motiv={motiv}>
          <BestaetigungAnsicht folie={folie} bestaetigt={bestaetigt} onBestaetigen={onBestaetigen} />
        </MitSymbol>
      );
    case "abschluss":
      return <MitSymbol folie={folie} motiv={motiv}><AbschlussAnsicht folie={folie} onAbschluss={onAbschluss} /></MitSymbol>;
    default:
      return <MitSymbol folie={folie} motiv={motiv}><FolieAnsicht folie={folie} /></MitSymbol>;
  }
}

/** Rahmen für alle Folien ab den Grundregeln: dunkler Grund, thematisches Symbol, Art als Klasse für die Animation. */
function MitSymbol({ folie, motiv, children }: { folie: OnboardingFolie; motiv: MotivArt; children: React.ReactNode }) {
  return (
    <div className={`ob-folie is-${folie.art}`}>
      {folie.art === "abschluss" && <div className="ob-polar" aria-hidden="true"><span /><span /><span /></div>}
      {/* Großes, feines Motiv hinter dem Inhalt */}
      <div className="ob-folie-motiv" aria-hidden="true">
        <FolieSymbol art={motiv} />
      </div>
      {children}
    </div>
  );
}

/** Willkommensbildschirm vor dem Intro: „Herzlich Willkommen, Vorname“ und Knopf ins Onboarding. */
function Willkommen({
  name,
  modus,
  sprache,
  onSprache,
  onWeiter,
  onSchliessen,
}: {
  name: string;
  modus: "pflicht" | "ansehen";
  sprache: Sprache;
  onSprache: (s: Sprache) => void;
  onWeiter: () => void;
  onSchliessen?: () => void;
}) {
  const t = useOberflaeche();
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    knopf.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="np-root ob-root is-dunkel ob-willkommen" role={modus === "ansehen" ? "dialog" : "main"} aria-modal={modus === "ansehen" ? true : undefined} aria-label={t.willkommen} lang={sprache}>
      <div className="ob-polar" aria-hidden="true"><span /><span /><span /></div>
      {modus === "ansehen" && (
        <button type="button" className="np-close ob-willkommen-zu" aria-label={t.schliessen} onClick={onSchliessen}>×</button>
      )}
      <div className="ob-willkommen-inhalt">
        <p className="ob-willkommen-eyebrow">Grabner Design · Onboarding</p>
        <h1 className="ob-willkommen-titel">
          <span className="ob-willkommen-gruss">{t.gruss}</span>
          <span className="ob-willkommen-name" aria-label={name}>
            {Array.from(name).map((z, i) => (
              <span key={i} aria-hidden="true" style={{ animationDelay: `${0.9 + i * 0.06}s` }}>{z === " " ? "\u00a0" : z}</span>
            ))}
          </span>
        </h1>
        <p className="ob-willkommen-lead">{t.schoen}</p>
        <div className="ob-sprache" role="group" aria-label={t.sprache}>
          {(
            [
              ["de", "Deutsch"],
              ["en", "English"],
            ] as const
          ).map(([s, label]) => (
            <button key={s} type="button" className="ob-sprache-knopf" aria-pressed={sprache === s} lang={s} onClick={() => onSprache(s)}>
              {label}
            </button>
          ))}
        </div>
        <button ref={knopf} type="button" className="ob-willkommen-btn" onClick={onWeiter}>
          {t.los} <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}

function DosDontsAnsicht({ folie }: { folie: DosDontsFolie }) {
  const spalten = [
    { art: "do" as const, kopf: "Do's", zeichen: "✓", punkte: folie.dos },
    { art: "dont" as const, kopf: "Don'ts", zeichen: "✕", punkte: folie.donts },
  ].filter((s) => s.punkte.length > 0);
  return (
    <section className="np-folie">
      <p className="np-eyebrow">{folie.eyebrow}</p>
      <h2 className="np-titel">{folie.titel}</h2>
      {folie.untertitel && <p className="ob-untertitel">{folie.untertitel}</p>}
      <div className={`ob-dd${spalten.length === 1 ? " is-eine" : ""}`}>
        {spalten.map((s) => (
          <div key={s.art} className={`ob-dd-spalte is-${s.art}`}>
            <h3 className="ob-dd-kopf">
              <span className="ob-dd-zeichen" aria-hidden="true">{s.zeichen}</span>
              {s.kopf}
            </h3>
            <ul>
              {s.punkte.map((p, i) => (
                <li key={p} style={{ animationDelay: `${i * 50}ms` }}>{p}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function BestaetigungAnsicht({
  folie,
  bestaetigt,
  onBestaetigen,
}: {
  folie: BestaetigungFolie;
  bestaetigt: boolean;
  onBestaetigen: () => Promise<Ergebnis>;
}) {
  const [haken, setHaken] = useState(bestaetigt);
  const [laeuft, setLaeuft] = useState(false);
  const t = useOberflaeche();
  const [fehler, setFehler] = useState<string | null>(null);

  const absenden = async () => {
    setLaeuft(true);
    setFehler(null);
    try {
      const r = await onBestaetigen();
      if (!r.ok) setFehler(r.fehler ?? t.fehlerBestaetigung);
    } catch {
      setFehler(t.keineVerbindung);
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <section className="np-folie ob-bestaetigung">
      <p className="np-eyebrow">Bestätigung</p>
      <h2 className="np-titel">{folie.titel}</h2>
      <p className="ob-hinweis">{folie.hinweis}</p>
      <label className="ob-check">
        <input
          type="checkbox"
          checked={haken}
          disabled={bestaetigt || laeuft}
          onChange={(e) => setHaken(e.target.checked)}
        />
        <span>{folie.checkbox}</span>
      </label>
      {bestaetigt ? (
        <p className="ob-ok" role="status">✓ Bestätigt – weiter mit der Schlutte.</p>
      ) : (
        <button type="button" className="ob-btn" disabled={!haken || laeuft} onClick={absenden}>
          {laeuft ? t.speichern : folie.button}
        </button>
      )}
      {fehler && <p className="ob-fehler" role="alert">{fehler}</p>}
    </section>
  );
}

function AbschlussAnsicht({ folie, onAbschluss }: { folie: AbschlussFolie; onAbschluss: () => Promise<Ergebnis> }) {
  const [laeuft, setLaeuft] = useState(false);
  const t = useOberflaeche();
  const [fehler, setFehler] = useState<string | null>(null);
  const los = async () => {
    setLaeuft(true);
    setFehler(null);
    try {
      const r = await onAbschluss();
      if (r.ok) {
        // Voller Seitenwechsel: das Layout prüft die Sperre neu
        window.location.assign("/");
        return;
      }
      setFehler(r.fehler ?? t.fehlerAbschluss);
    } catch {
      setFehler(t.keineVerbindung);
    }
    setLaeuft(false);
  };
  return (
    <section className="np-folie np-folie-titel">
      <p className="np-eyebrow">{folie.eyebrow}</p>
      <h2 className="np-titel np-titel-gross">{folie.titel}</h2>
      <p className="np-lead">{folie.lead}</p>
      <button type="button" className="ob-btn" onClick={los} disabled={laeuft}>
        {laeuft ? t.moment : folie.button}
      </button>
      {fehler && <p className="ob-fehler" role="alert">{fehler}</p>}
    </section>
  );
}

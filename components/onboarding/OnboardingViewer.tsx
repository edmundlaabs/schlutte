"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FolieAnsicht } from "@/components/news/FolieInhalt";
import { BeastSlider } from "@/components/onboarding/BeastSlider";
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
};

const nieAbonnieren = () => () => {};

/** Raketenstart nach „Beast Mode On“: erst rumpeln, dann in die Tiefe. Dauer in ms. */
const START_RUMPELN = 1500;
const START_WEG = 1100;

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
  }, [modus, onSchliessen, weiter, zurueck]);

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
  const aktuell = flach[index];
  const k = kapitel[aktuell.ki];
  const istLetzte = index === gesamt - 1;
  const weiterGesperrt = index >= maxIndex && !istLetzte;
  const istDunkel = aktuell.folie.art === "spirit" || aktuell.folie.art === "philosophie";
  // Zeitstrahl: die Philosophie-Folien des aktuellen Kapitels mit ihrer flachen Position
  const stationen =
    aktuell.folie.art === "philosophie"
      ? flach.flatMap((x, i) => (x.ki === aktuell.ki && x.folie.art === "philosophie" ? [{ kurz: x.folie.kurz, index: i }] : []))
      : [];
  const kopfTitel =
    modus === "pflicht" || kapitel.length > 1
      ? `Kapitel ${aktuell.ki + 1} von ${kapitel.length} · ${k.titel}`
      : (titel ?? k.titel);

  return (
    <div
      ref={rootRef}
      className={`np-root ob-root${istDunkel ? " is-dunkel" : ""}${phase !== "ruhe" ? ` is-start is-${phase}` : ""}`}
      role={modus === "ansehen" ? "dialog" : "main"}
      aria-modal={modus === "ansehen" ? true : undefined}
      aria-label={titel ?? "Onboarding"}
    >
      <div className="np-kopf">
        <div className="ob-kopf-text">
          <span className="ob-kapitel">{kopfTitel}</span>
          <span className="ob-folie-nr" aria-live="polite">
            Folie {aktuell.fi + 1} von {k.folien.length}
          </span>
        </div>
        {modus === "ansehen" && (
          <button type="button" className="np-close" aria-label="Schließen" onClick={onSchliessen}>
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
            {aktuell.folie.art === "philosophie" && (
              <PhilosophieAnsicht key={index} folie={aktuell.folie} nummer={stationen.findIndex((s) => s.index === index) + 1} />
            )}
          </div>
        ) : (
          <FolieInhalt
            key={index}
            folie={aktuell.folie}
            bestaetigt={bestaetigt}
            onBestaetigen={async () => {
              const r = (await onBestaetigen?.()) ?? { ok: false, fehler: "Bestätigen ist hier nicht möglich." };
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
        <div className="np-fuss ob-fuss-start">
          <BeastSlider label="Beast Mode On" gestartet={phase !== "ruhe"} onStart={abheben} />
        </div>
      ) : (
      <div className="np-fuss">
        <button type="button" className="np-nav" onClick={zurueck} disabled={index === 0} aria-label="Vorherige Folie">
          ← <span className="ob-nav-text">Zurück</span>
        </button>
        {istLetzte ? (
          modus === "ansehen" ? (
            <button type="button" className="np-nav np-nav-haupt" onClick={onSchliessen}>
              Fertig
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
            aria-label={weiterGesperrt ? "Weiter – erst bestätigen" : "Nächste Folie"}
          >
            Weiter →
          </button>
        )}
      </div>
      )}
    </div>
  );
}

function FolieInhalt({
  folie,
  bestaetigt,
  onBestaetigen,
  onAbschluss,
}: {
  folie: OnboardingFolie;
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
      return <DosDontsAnsicht folie={folie} />;
    case "bestaetigung":
      return <BestaetigungAnsicht folie={folie} bestaetigt={bestaetigt} onBestaetigen={onBestaetigen} />;
    case "abschluss":
      return <AbschlussAnsicht folie={folie} onAbschluss={onAbschluss} />;
    default:
      return <FolieAnsicht folie={folie} />;
  }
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
  const [fehler, setFehler] = useState<string | null>(null);

  const absenden = async () => {
    setLaeuft(true);
    setFehler(null);
    try {
      const r = await onBestaetigen();
      if (!r.ok) setFehler(r.fehler ?? "Bestätigung konnte nicht gespeichert werden. Bitte erneut versuchen.");
    } catch {
      setFehler("Keine Verbindung. Bitte erneut versuchen.");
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
          {laeuft ? "Speichern …" : folie.button}
        </button>
      )}
      {fehler && <p className="ob-fehler" role="alert">{fehler}</p>}
    </section>
  );
}

function AbschlussAnsicht({ folie, onAbschluss }: { folie: AbschlussFolie; onAbschluss: () => Promise<Ergebnis> }) {
  const [laeuft, setLaeuft] = useState(false);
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
      setFehler(r.fehler ?? "Abschluss konnte nicht gespeichert werden. Bitte erneut versuchen.");
    } catch {
      setFehler("Keine Verbindung. Bitte erneut versuchen.");
    }
    setLaeuft(false);
  };
  return (
    <section className="np-folie np-folie-titel">
      <p className="np-eyebrow">{folie.eyebrow}</p>
      <h2 className="np-titel np-titel-gross">{folie.titel}</h2>
      <p className="np-lead">{folie.lead}</p>
      <button type="button" className="ob-btn" onClick={los} disabled={laeuft}>
        {laeuft ? "Einen Moment …" : folie.button}
      </button>
      {fehler && <p className="ob-fehler" role="alert">{fehler}</p>}
    </section>
  );
}

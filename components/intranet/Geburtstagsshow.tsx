"use client";

import "@/styles/geburtstag.css";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { starteTeilchen } from "./geburtstag-partikel";

/** Einmal je Öffnen der Webseite, nicht bei jedem Zurück zur Startseite. */
let gelaufen = false;

const weich = "cubic-bezier(0.16, 1, 0.3, 1)";
const hart = "cubic-bezier(0.7, 0, 0.84, 0)";

/** Auftritte der vier Wörter: jedes schlägt aus einer anderen Richtung ein. */
const WOERTER: { text: string; von: string; nach: string; x: number }[] = [
  { text: "Alles", von: "translateX(-120vw) skewX(35deg)", nach: "translateX(90vw) skewX(-30deg)", x: 0.35 },
  { text: "Gute", von: "translateX(120vw) skewX(-35deg)", nach: "translateY(-90vh) rotate(-20deg)", x: 0.65 },
  { text: "zum", von: "translateY(-110vh) rotate(50deg)", nach: "scale(0) rotate(-180deg)", x: 0.5 },
  { text: "Geburtstag", von: "scale(9)", nach: "scale(5)", x: 0.5 },
];

const WORT_START = 2700;
const WORT_TAKT = 780;
const FINALE = WORT_START + WOERTER.length * WORT_TAKT + 450;
const ENDE = FINALE + 4200;

/** Knopf „Nochmal ansehen“ und die Show, die am Geburtstag beim Öffnen der Seite von selbst startet. */
export function Geburtstagsshow({ name }: { name: string }) {
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    if (gelaufen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // In einem Hintergrund-Tab erst starten, wenn er angesehen wird.
    const start = () => {
      if (gelaufen || document.visibilityState !== "visible") return;
      gelaufen = true;
      setLaeuft(true);
    };
    const t = setTimeout(start, 350);
    document.addEventListener("visibilitychange", start);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return (
    <>
      <button type="button" className="gbt-nochmal" onClick={() => setLaeuft(true)} disabled={laeuft}>
        Nochmal ansehen
      </button>
      {laeuft && createPortal(<Buehne name={name} onEnde={() => setLaeuft(false)} />, document.body)}
    </>
  );
}

/** Schrift so groß, dass der Text das Bild füllt, ohne überzustehen. */
function einpassen(el: HTMLElement, breite: number, hoehe: number) {
  el.style.fontSize = "100px";
  const faktor = Math.min((window.innerWidth * breite) / el.offsetWidth, (window.innerHeight * hoehe) / el.offsetHeight);
  el.style.fontSize = `${100 * faktor}px`;
}

function Buehne({ name, onEnde }: { name: string; onEnde: () => void }) {
  const wurzel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ende = useRef(onEnde);

  useEffect(() => {
    const w = wurzel.current!;
    const $ = (s: string) => w.querySelector<HTMLElement>(s)!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const teilchen = starteTeilchen(canvas.current!);
    const uhren: ReturnType<typeof setTimeout>[] = [];
    const animationen: Animation[] = [];
    let schluss = false;

    const um = (ms: number, fn: () => void) => uhren.push(setTimeout(() => { if (!schluss) fn(); }, ms));
    const bewege = (el: Element, bilder: Keyframe[], opt: KeyframeAnimationOptions) => {
      const a = el.animate(bilder, { fill: "both", ...opt });
      animationen.push(a);
      return a;
    };

    const vorherFokus = document.activeElement as HTMLElement | null;
    const vorherScroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    $(".gbt-weiter").focus({ preventScroll: true });

    const vorhang = (zu: boolean) => {
      w.querySelectorAll(".gbt-vorhang").forEach((v, i) => {
        const weg = `translateY(${i ? 101 : -101}%)`;
        bewege(v, [{ transform: zu ? weg : "none" }, { transform: zu ? "none" : weg }],
          ruhig ? { duration: 1 } : { duration: zu ? 420 : 900, easing: zu ? hart : "cubic-bezier(0.76, 0, 0.24, 1)" });
      });
    };

    /** Vorhang auf, die Startseite kommt zurück; die letzten Teilchen fallen noch darüber. */
    const beenden = () => {
      if (schluss) return;
      schluss = true;
      uhren.forEach(clearTimeout);
      w.classList.add("is-vorbei");
      document.documentElement.style.overflow = vorherScroll;
      vorherFokus?.focus?.({ preventScroll: true });
      bewege($(".gbt-buehne"), [{ opacity: 1, transform: "none" }, { opacity: 0, transform: ruhig ? "none" : "scale(1.6)" }],
        { duration: 450, easing: "ease-in" });
      vorhang(false);
      if (!ruhig) teilchen.regne(3);
      teilchen.auslaufen(() => ende.current());
      // Ohne Teilchen (ruhige Fassung) erst nach dem Ausblenden abbauen.
      if (ruhig) uhren.push(setTimeout(() => ende.current(), 500));
    };

    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        beenden();
      } else if (e.key === "Tab") {
        e.preventDefault();
      }
    };
    const klick = () => beenden();
    window.addEventListener("keydown", taste, true);
    w.addEventListener("click", klick);

    const einschlag = (staerke: number) => {
      const s = staerke;
      bewege($(".gbt-buehne"), [
        { transform: "none" },
        { transform: `translate(${-s}px, ${s * 0.8}px) rotate(${-s / 22}deg)` },
        { transform: `translate(${s * 0.8}px, ${-s * 0.6}px) rotate(${s / 26}deg)` },
        { transform: `translate(${-s * 0.4}px, ${s * 0.3}px)` },
        { transform: "none" },
      ], { duration: 380 });
      bewege($(".gbt-welle"), [{ transform: "scale(0)", opacity: 0.9 }, { transform: "scale(1)", opacity: 0 }], { duration: 800, easing: weich });
    };

    const nameEl = $(".gbt-name");
    const buchstaben = [...nameEl.querySelectorAll("span")];
    const woerter = [...w.querySelectorAll<HTMLElement>(".gbt-wort")];

    const ablauf = () => {
      einpassen(nameEl, 0.86, 0.5);
      woerter.forEach((el) => einpassen(el, 0.88, 0.5));
      einpassen($(".gbt-finale-name"), 0.86, 0.42);
      einpassen($(".gbt-finale-text"), 0.8, 0.09);

      vorhang(true);
      if (ruhig) {
        um(200, () => bewege($(".gbt-finale"), [{ opacity: 0 }, { opacity: 1 }], { duration: 600 }));
        um(5000, beenden);
        return;
      }

      // Der Name: Buchstaben fliegen aus der Tiefe zusammen, Einschlag, dann durch die Kamera.
      um(650, () => {
        nameEl.style.visibility = "visible";
        buchstaben.forEach((b, i) => {
          const r = () => Math.random() - 0.5;
          bewege(b, [
            { transform: `translate(${r() * 160}vw, ${r() * 160}vh) rotate(${r() * 540}deg) scale(${3 + Math.random() * 4})`, opacity: 0 },
            { opacity: 1, offset: 0.4 },
            { transform: "none", opacity: 1 },
          ], { duration: 750, delay: i * (240 / buchstaben.length), easing: "cubic-bezier(0.5, 0, 0.1, 1)" });
        });
      });
      um(1500, () => {
        einschlag(22);
        teilchen.knall(0.5, 0.5, 260, 1100);
        bewege(nameEl, [{ transform: "scale(1)" }, { transform: "scale(1.09)" }], { duration: 950, easing: "linear" });
      });
      um(2400, () => bewege(nameEl, [{ transform: "scale(1.09)", opacity: 1 }, { transform: "scale(14)", opacity: 0 }], { duration: 380, easing: hart }));

      WOERTER.forEach((wort, i) => {
        const start = WORT_START + i * WORT_TAKT;
        const letztes = i === WOERTER.length - 1;
        um(start, () => {
          woerter[i].style.visibility = "visible";
          bewege(woerter[i], [{ transform: wort.von, opacity: letztes ? 0 : 1 }, { transform: "none", opacity: 1 }], { duration: 260, easing: hart });
        });
        um(start + 250, () => {
          einschlag(letztes ? 34 : 16);
          teilchen.knall(wort.x, 0.5, letztes ? 340 : 130, letztes ? 1300 : 800, !letztes);
        });
        um(letztes ? FINALE - 240 : start + WORT_TAKT - 170, () =>
          bewege(woerter[i], [{ transform: "none", opacity: 1 }, { transform: wort.nach, opacity: 0 }], { duration: 240, easing: hart }));
      });

      // Finale: ganzer Glückwunsch, Lichtstrahlen, Kanonen und Feuerwerk.
      um(FINALE, () => {
        bewege($(".gbt-strahlen"), [{ opacity: 0 }, { opacity: 1 }], { duration: 900 });
        bewege($(".gbt-finale"), [
          { transform: "scale(0.2) rotate(-8deg)", opacity: 0 },
          { transform: "scale(1.12) rotate(1.5deg)", opacity: 1, offset: 0.6 },
          { transform: "none", opacity: 1 },
        ], { duration: 700, easing: weich });
        einschlag(26);
        teilchen.kanonen(220);
        teilchen.knall(0.5, 0.5, 220, 1200);
      });
      for (let t = FINALE + 100; t < ENDE - 900; t += 230) um(t, teilchen.rakete);
      um(FINALE + 1700, () => teilchen.kanonen(180));
      um(ENDE, beenden);
    };

    // Die fette Schrift lädt der Browser erst bei Bedarf – sonst stimmen die gemessenen Größen nicht.
    const schrift = document.fonts.load('700 100px "IBM Plex Sans"').catch(() => undefined);
    let abgebaut = false;
    Promise.race([schrift, new Promise((r) => setTimeout(r, 1000))]).then(() => {
      if (!abgebaut && !schluss) ablauf();
    });

    return () => {
      abgebaut = true;
      schluss = true;
      uhren.forEach(clearTimeout);
      animationen.forEach((a) => a.cancel());
      teilchen.stopp();
      window.removeEventListener("keydown", taste, true);
      w.removeEventListener("click", klick);
      document.documentElement.style.overflow = vorherScroll;
    };
  }, []);

  return (
    <div ref={wurzel} className="gbt no-print" role="dialog" aria-modal="true" aria-label={`Alles Gute zum Geburtstag, ${name}!`}>
      <div className="gbt-vorhang is-oben" />
      <div className="gbt-vorhang is-unten" />
      <div className="gbt-buehne" aria-hidden="true">
        <div className="gbt-strahlen" />
        <div className="gbt-welle" />
        <div className="gbt-mitte">
          <div className="gbt-text gbt-name">{[...name].map((b, i) => <span key={i}>{b === " " ? "\u00a0" : b}</span>)}</div>
        </div>
        {WOERTER.map((w) => (
          <div key={w.text} className="gbt-mitte"><div className="gbt-text gbt-wort">{w.text}</div></div>
        ))}
        <div className="gbt-mitte">
          <div className="gbt-finale">
            <div className="gbt-text gbt-finale-text">Alles Gute zum Geburtstag</div>
            <div className="gbt-text gbt-finale-name">{name}!</div>
          </div>
        </div>
      </div>
      <canvas ref={canvas} className="gbt-canvas" aria-hidden="true" />
      <button type="button" className="gbt-weiter">Überspringen</button>
    </div>
  );
}

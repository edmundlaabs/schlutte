/** Teilchen der Geburtstagsshow auf einem Canvas: Funken, Raketen, Konfetti. Nur im Browser verwenden. */
const FARBEN = ["#F2C14E", "#C9A86A", "#E4572E", "#2E9BD6", "#5BC27A", "#F08BB4", "#FBF9F4"];
const MAX_TEILE = 1400;

type Teil = {
  art: "funke" | "rakete" | "konfetti";
  x: number; y: number; vx: number; vy: number;
  alter: number; leben: number; groesse: number; farbe: string; phase: number;
};

const zufall = (von: number, bis: number) => von + Math.random() * (bis - von);
const farbe = () => FARBEN[Math.floor(Math.random() * FARBEN.length)];

export function starteTeilchen(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let teile: Teil[] = [];
  let raf = 0;
  let letzte = 0;
  let regen = 0; // restliche Sekunden Konfettiregen
  let wennLeer: (() => void) | null = null;

  const groesse = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  groesse();
  window.addEventListener("resize", groesse);

  const neu = (t: Omit<Teil, "alter" | "phase">) => {
    if (teile.length < MAX_TEILE) teile.push({ ...t, alter: 0, phase: zufall(0, Math.PI * 2) });
  };

  /** Explosion; x und y als Anteil des Bildes (0–1). */
  const knall = (ax: number, ay: number, anzahl: number, wucht: number, einfarbig = false) => {
    const f = farbe();
    for (let i = 0; i < anzahl; i++) {
      const w = zufall(0, Math.PI * 2);
      const v = wucht * Math.sqrt(Math.random());
      neu({
        art: "funke", x: ax * window.innerWidth, y: ay * window.innerHeight,
        vx: Math.cos(w) * v, vy: Math.sin(w) * v,
        leben: zufall(0.7, 1.7), groesse: zufall(1.5, 3.5), farbe: einfarbig && Math.random() < 0.8 ? f : farbe(),
      });
    }
  };

  const rakete = () => {
    const h = window.innerHeight;
    const steig = zufall(0.55, 0.85) * h;
    // Mit Schwerkraft 700 px/s² genau bis zur Zielhöhe, dort zündet sie.
    const v = Math.sqrt(2 * 700 * steig);
    neu({ art: "rakete", x: zufall(0.1, 0.9) * window.innerWidth, y: h, vx: zufall(-50, 50), vy: -v, leben: v / 700, groesse: 3, farbe: farbe() });
  };

  /** Konfettikanonen aus beiden unteren Ecken. */
  const kanonen = (anzahl: number) => {
    const h = window.innerHeight;
    for (let i = 0; i < anzahl; i++) {
      const links = i % 2 === 0;
      const w = zufall(0.9, 1.45);
      const v = zufall(0.7, 1.6) * Math.sqrt(h) * 34;
      neu({
        art: "konfetti", x: links ? -10 : window.innerWidth + 10, y: h * 0.95,
        vx: (links ? 1 : -1) * Math.cos(w) * v, vy: -Math.sin(w) * v,
        leben: 14, groesse: zufall(6, 12), farbe: farbe(),
      });
    }
  };

  const bild = (jetzt: number) => {
    const dt = Math.min((jetzt - (letzte || jetzt)) / 1000, 0.05);
    letzte = jetzt;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    if (regen > 0) {
      regen -= dt;
      const menge = (w / 14) * dt;
      for (let i = 0; i < Math.floor(menge) + (Math.random() < menge % 1 ? 1 : 0); i++) {
        neu({ art: "konfetti", x: zufall(0, w), y: -20, vx: 0, vy: zufall(150, 300), leben: 14, groesse: zufall(6, 12), farbe: farbe() });
      }
    }

    const alt = teile;
    teile = [];
    for (const t of alt) {
      t.alter += dt;
      if (t.alter >= t.leben) {
        if (t.art === "rakete") knall(t.x / w, t.y / h, 90, 420, true);
        continue;
      }
      if (t.y > h + 30 && t.vy > 0) continue;

      if (t.art === "konfetti") {
        const brems = Math.exp(-1.6 * dt);
        t.vx *= brems;
        t.vy = t.vy < 220 ? Math.min(t.vy + 620 * dt, 220 + t.groesse * 8) : t.vy;
        t.x += (t.vx + Math.sin(t.alter * 3 + t.phase) * 45) * dt;
        t.y += t.vy * dt;
        const dreh = t.alter * (2 + t.phase / 2) + t.phase;
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(dreh);
        ctx.scale(1, Math.cos(dreh * 1.7));
        ctx.fillStyle = t.farbe;
        ctx.fillRect(-t.groesse / 2, -t.groesse * 0.7, t.groesse, t.groesse * 1.4);
        ctx.restore();
      } else {
        if (t.art === "funke") {
          const brems = Math.exp(-1.8 * dt);
          t.vx *= brems;
          t.vy = t.vy * brems + 260 * dt;
        } else {
          t.vy += 700 * dt;
        }
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        ctx.globalAlpha = t.art === "funke" ? 1 - (t.alter / t.leben) ** 2 : 1;
        ctx.strokeStyle = t.farbe;
        ctx.lineWidth = t.groesse;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(t.x - t.vx * 0.045, t.y - t.vy * 0.045);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      teile.push(t);
    }

    if (wennLeer && regen <= 0 && !teile.length) {
      wennLeer();
      return;
    }
    raf = requestAnimationFrame(bild);
  };
  raf = requestAnimationFrame(bild);

  return {
    knall,
    rakete,
    kanonen,
    regne: (sekunden: number) => { regen = sekunden; },
    /** Ruft fn auf, sobald alles aus dem Bild gefallen ist. */
    auslaufen: (fn: () => void) => { wennLeer = fn; },
    stopp: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", groesse);
    },
  };
}

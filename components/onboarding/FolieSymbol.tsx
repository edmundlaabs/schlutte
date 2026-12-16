"use client";

import type { ReactNode } from "react";
import type { MotivArt } from "@/lib/onboarding/motiv";

/**
 * Großes Hintergrund-Motiv je Folie (Grundregeln bis „Die Schlutte“): feine Linienzeichnung passend zum Thema
 * (Auswahl: lib/onboarding/motiv.ts), liegt dezent hinter dem Inhalt, zeichnet sich langsam selbst und bewegt sich
 * danach nur leise (Zeiger, Zahnräder, Wellen …). Linien bleiben bei jeder Größe 1 px fein (non-scaling-stroke).
 * Styles: styles/onboarding.css, .ob-hm*.
 */

const W = 480;
const H = 360;

/** Punkt auf einem Kreis (Winkel in Grad, 0 = oben, im Uhrzeigersinn). */
function polar(cx: number, cy: number, r: number, grad: number): [number, number] {
  const w = ((grad - 90) * Math.PI) / 180;
  return [+(cx + r * Math.cos(w)).toFixed(1), +(cy + r * Math.sin(w)).toFixed(1)];
}

/** Linie, die sich zeichnet; i = Reihenfolge. */
function L({ d, i, k = "" }: { d: string; i: number; k?: string }) {
  return <path d={d} pathLength={1} className={`ob-hm-strich ${k}`} style={{ animationDelay: `${0.2 + i * 0.16}s` }} />;
}
function O({ cx, cy, r, i, k = "" }: { cx: number; cy: number; r: number; i: number; k?: string }) {
  return <circle cx={cx} cy={cy} r={r} pathLength={1} className={`ob-hm-strich ${k}`} style={{ animationDelay: `${0.2 + i * 0.16}s` }} />;
}
/** Funkeln (Stern aus vier Spitzen). */
function Funke({ x, y, s = 8, spaet = 0 }: { x: number; y: number; s?: number; spaet?: number }) {
  const d = `M${x} ${y - s} L${x + s * 0.22} ${y - s * 0.22} L${x + s} ${y} L${x + s * 0.22} ${y + s * 0.22} L${x} ${y + s} L${x - s * 0.22} ${y + s * 0.22} L${x - s} ${y} L${x - s * 0.22} ${y - s * 0.22} Z`;
  return <path d={d} className="ob-hm-funke" style={{ animationDelay: `${1.8 + spaet}s` }} />;
}

/** Zahnrad als ein Pfad. */
function zahnradPfad(cx: number, cy: number, r: number, zaehne: number, tiefe: number): string {
  const teile: string[] = [];
  const schritt = 360 / zaehne;
  for (let z = 0; z < zaehne; z++) {
    const a = z * schritt;
    const p = [
      polar(cx, cy, r - tiefe, a),
      polar(cx, cy, r - tiefe, a + schritt * 0.18),
      polar(cx, cy, r, a + schritt * 0.3),
      polar(cx, cy, r, a + schritt * 0.62),
      polar(cx, cy, r - tiefe, a + schritt * 0.74),
    ];
    teile.push(`${z === 0 ? "M" : "L"}${p[0][0]} ${p[0][1]} L${p[1][0]} ${p[1][1]} L${p[2][0]} ${p[2][1]} L${p[3][0]} ${p[3][1]} L${p[4][0]} ${p[4][1]}`);
  }
  return `${teile.join(" ")} Z`;
}

const MOTIVE: Record<MotivArt, () => ReactNode> = {
  uhr: () => {
    const cx = 250, cy = 180;
    const klein = Array.from({ length: 60 }, (_, i) => i)
      .filter((i) => i % 5 !== 0)
      .map((i) => {
        const [x1, y1] = polar(cx, cy, 128, i * 6);
        const [x2, y2] = polar(cx, cy, 122, i * 6);
        return `M${x1} ${y1} L${x2} ${y2}`;
      })
      .join(" ");
    const gross = Array.from({ length: 12 }, (_, i) => {
      const [x1, y1] = polar(cx, cy, 128, i * 30);
      const [x2, y2] = polar(cx, cy, 110, i * 30);
      return `M${x1} ${y1} L${x2} ${y2}`;
    }).join(" ");
    // Arbeitszeit 7–16 Uhr als Bogen außen
    const [ax, ay] = polar(cx, cy, 152, 210);
    const [bx, by] = polar(cx, cy, 152, 480);
    return (
      <>
        <O cx={cx} cy={cy} r={140} i={0} />
        <O cx={cx} cy={cy} r={170} i={1} k="is-zart" />
        <L d={klein} i={2} k="is-zart" />
        <L d={gross} i={3} />
        <L d={`M${ax} ${ay} A152 152 0 1 1 ${bx} ${by}`} i={4} k="is-messing" />
        <g className="ob-hm-drehen is-langsam" style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <L d={`M${cx} ${cy + 14} L${cx} ${cy - 104}`} i={6} />
        </g>
        <g style={{ transform: `rotate(-60deg)`, transformOrigin: `${cx}px ${cy}px` }}>
          <L d={`M${cx} ${cy + 10} L${cx} ${cy - 70}`} i={5} />
        </g>
        <g className="ob-hm-drehen" style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <L d={`M${cx} ${cy + 24} L${cx} ${cy - 120}`} i={7} k="is-messing" />
        </g>
        <circle cx={cx} cy={cy} r={3} className="ob-hm-punkt" />
      </>
    );
  },
  kalender: () => {
    const x0 = 70, y0 = 70, b = 350, h = 250, kopf = 46;
    const sp = b / 7, zh = (h - kopf) / 5;
    const raster = [
      ...Array.from({ length: 6 }, (_, k) => `M${x0 + sp * (k + 1)} ${y0 + kopf} V${y0 + h}`),
      ...Array.from({ length: 4 }, (_, k) => `M${x0} ${y0 + kopf + zh * (k + 1)} H${x0 + b}`),
    ].join(" ");
    return (
      <>
        <L d={`M${x0} ${y0} H${x0 + b} V${y0 + h} H${x0} Z`} i={0} />
        <L d={`M${x0} ${y0 + kopf} H${x0 + b}`} i={1} />
        <L d={`M${x0 + 70} ${y0 - 16} V${y0 + 14} M${x0 + b - 70} ${y0 - 16} V${y0 + 14}`} i={2} />
        <L d={raster} i={3} k="is-zart" />
        {/* Urlaub: eine Woche markiert */}
        <L d={`M${x0 + sp + 6} ${y0 + kopf + zh * 2 + 6} H${x0 + sp * 6 - 6} V${y0 + kopf + zh * 3 - 6} H${x0 + sp + 6} Z`} i={5} k="is-messing" />
        <L d={`M${x0 + sp * 4 + 10} ${y0 + kopf + zh * 4 + 10} L${x0 + sp * 5 - 10} ${y0 + kopf + zh * 5 - 10} M${x0 + sp * 5 - 10} ${y0 + kopf + zh * 4 + 10} L${x0 + sp * 4 + 10} ${y0 + kopf + zh * 5 - 10}`} i={6} k="is-zart" />
        <g className="ob-hm-drehen is-sehr-langsam" style={{ transformOrigin: "430px 52px" }}>
          <O cx={430} cy={52} r={20} i={7} k="is-messing" />
          <L
            d={Array.from({ length: 8 }, (_, k) => {
              const [x1, y1] = polar(430, 52, 28, k * 45);
              const [x2, y2] = polar(430, 52, 38, k * 45);
              return `M${x1} ${y1} L${x2} ${y2}`;
            }).join(" ")}
            i={8}
            k="is-messing is-zart"
          />
        </g>
      </>
    );
  },
  ordnung: () => {
    const punkte: ReactNode[] = [];
    for (let y = 60; y <= 300; y += 24) for (let x = 60; x <= 440; x += 24) punkte.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={1.1} className="ob-hm-raster" />);
    return (
      <>
        {punkte}
        <L d="M48 48 H452 V312 H48 Z" i={0} />
        {/* Schattenrisse und Werkzeuge an der Lochwand */}
        <L d="M100 90 H150 V118 H132 V250 H118 V118 H100 Z" i={1} k="is-zart is-gestrichelt" />
        <L d="M104 94 H146 V114 H128 V246 H122 V114 H104 Z" i={2} />
        <L d="M196 84 V256 M196 84 L212 100 V256 H196" i={3} />
        <L d="M260 84 H288 V96 H278 V200 L274 236 L270 200 V96 H260 Z" i={4} />
        <L d="M330 90 L400 90 L400 104 L344 104 L344 254 L330 254 Z" i={5} k="is-messing" />
        <L d="M240 280 H420" i={6} k="is-zart" />
        <Funke x={420} y={70} s={10} />
        <Funke x={170} y={270} s={7} spaet={1.2} />
        <Funke x={300} y={250} s={6} spaet={2.1} />
      </>
    );
  },
  personen: () => (
    <>
      <O cx={190} cy={130} r={40} i={0} />
      <L d="M110 300 C110 220 146 186 190 186 C234 186 266 214 272 262" i={1} />
      <O cx={312} cy={150} r={34} i={2} />
      <L d="M248 300 C250 236 280 206 312 206 C350 206 384 236 386 300" i={3} />
      <L d="M150 70 A120 120 0 0 1 360 92" i={4} k="is-messing" />
      <L d="M60 300 H420" i={5} k="is-zart" />
      <g className="ob-hm-puls">
        <O cx={252} cy={60} r={6} i={6} k="is-messing" />
      </g>
    </>
  ),
  glocke: () => (
    <>
      <g className="ob-hm-schwingen" style={{ transformOrigin: "240px 70px" }}>
        <L d="M180 240 V160 A60 60 0 0 1 300 160 V240 L318 262 H162 Z" i={0} />
        <L d="M228 280 A12 12 0 0 0 252 280" i={1} k="is-messing" />
        <L d="M240 70 V98" i={2} />
        <O cx={240} cy={64} r={6} i={3} />
      </g>
      {[0, 1, 2].map((k) => (
        <g key={k} className="ob-hm-welle" style={{ animationDelay: `${1.6 + k * 0.7}s` }}>
          <path d={`M${150 - k * 34} ${120 - k * 10} A${110 + k * 40} ${110 + k * 40} 0 0 0 ${150 - k * 34} ${250 + k * 10}`} className="ob-hm-linie" />
          <path d={`M${330 + k * 34} ${120 - k * 10} A${110 + k * 40} ${110 + k * 40} 0 0 1 ${330 + k * 34} ${250 + k * 10}`} className="ob-hm-linie" />
        </g>
      ))}
    </>
  ),
  schloss: () => (
    <>
      <L d="M190 160 V110 A50 50 0 0 1 290 110 V160" i={0} />
      <L d="M206 160 V112 A34 34 0 0 1 274 112 V160" i={1} k="is-zart" />
      <L d="M160 160 H320 V300 H160 Z" i={2} />
      <O cx={240} cy={215} r={14} i={3} k="is-messing" />
      <L d="M234 228 L230 262 H250 L246 228" i={4} k="is-messing" />
      <g className="ob-hm-wippen" style={{ transformOrigin: "380px 120px" }}>
        <O cx={380} cy={120} r={24} i={5} />
        <O cx={380} cy={120} r={8} i={6} k="is-zart" />
        <L d="M380 144 V300 M380 250 H404 M380 276 H398" i={7} k="is-messing" />
      </g>
    </>
  ),
  werkzeug: () => {
    const zoll = Array.from({ length: 21 }, (_, k) => `M${60 + k * 18} 300 V${k % 5 === 0 ? 284 : 292}`).join(" ");
    return (
      <>
        <g className="ob-hm-klopfen" style={{ transformOrigin: "300px 250px" }}>
          <L d="M110 80 L190 40 L218 76 L138 118 Z" i={0} k="is-messing" />
          <L d="M176 84 L300 250" i={1} />
          <L d="M186 78 L310 244" i={2} k="is-zart" />
        </g>
        <L d="M372 70 A34 34 0 1 0 402 126 L336 230 A16 16 0 1 1 312 214 L380 112" i={3} />
        <L d="M60 300 H440 M60 312 H440" i={4} k="is-zart" />
        <L d={zoll} i={5} k="is-zart" />
        <O cx={420} cy={240} r={10} i={6} />
        <L d="M414 240 H426 M420 234 V246" i={7} k="is-messing" />
      </>
    );
  },
  diamant: () => (
    <>
      {Array.from({ length: 12 }, (_, k) => {
        const [x1, y1] = polar(240, 170, 170, k * 30 + 15);
        const [x2, y2] = polar(240, 170, 220, k * 30 + 15);
        return <path key={k} d={`M${x1} ${y1} L${x2} ${y2}`} className="ob-hm-strahl" style={{ animationDelay: `${1.6 + k * 0.1}s` }} />;
      })}
      <L d="M160 90 H320 L380 150 L240 310 L100 150 Z" i={0} />
      <L d="M100 150 H380" i={1} />
      <L d="M160 90 L200 150 L240 310 L280 150 L320 90" i={2} k="is-messing" />
      <L d="M200 150 L240 90 L280 150 M160 90 L130 150 M320 90 L350 150" i={3} k="is-zart" />
      <Funke x={360} y={86} s={12} />
      <Funke x={120} y={220} s={7} spaet={1.4} />
    </>
  ),
  lupe: () => {
    const furnier = Array.from({ length: 9 }, (_, k) => `M${80 + k * 36} 70 C${90 + k * 36} 140 ${70 + k * 36} 220 ${84 + k * 36} 300`).join(" ");
    return (
      <>
        <L d="M60 60 H420 V310 H60 Z" i={0} />
        <L d="M240 60 V310" i={1} />
        <L d={furnier} i={2} k="is-zart" />
        <L d="M226 170 V200 M254 170 V200" i={3} />
        <g className="ob-hm-schwenk">
          <O cx={310} cy={150} r={62} i={4} k="is-messing" />
          <O cx={310} cy={150} r={56} i={5} k="is-zart" />
          <L d="M354 194 L420 260" i={6} k="is-messing" />
          <L d="M286 152 L302 168 L334 134" i={7} />
        </g>
      </>
    );
  },
  dokument: () => (
    <>
      <L d="M130 90 H290 L330 130 V330 H130 Z" i={0} k="is-zart" />
      <L d="M110 70 H270 L310 110 V310 H110 Z" i={1} k="is-zart" />
      <L d="M90 50 H250 L290 90 V290 H90 Z" i={2} />
      <L d="M250 50 V90 H290" i={3} />
      <L d="M116 120 H250 M116 146 H264 M116 172 H230 M116 198 H260 M116 224 H200" i={4} k="is-zart" />
      <L d="M116 256 H180" i={5} k="is-messing" />
      <g className="ob-hm-schreiben" style={{ transformOrigin: "380px 260px" }}>
        <L d="M400 80 L420 100 L330 270 L306 282 L310 256 Z" i={6} />
        <L d="M394 92 L412 110" i={7} k="is-messing" />
      </g>
    </>
  ),
  zeichnung: () => (
    <>
      <L d="M40 40 H440 V320 H40 Z" i={0} k="is-zart" />
      {/* Sideboard in Ansicht, mit Maßketten */}
      <L d="M90 120 H330 V240 H90 Z" i={1} />
      <L d="M170 120 V240 M250 120 V240" i={2} k="is-zart" />
      <L d="M100 240 L96 270 M320 240 L324 270" i={3} />
      <L d="M160 176 V184 M180 176 V184 M260 176 V184" i={4} />
      <L d="M90 96 H330 M90 90 V102 M330 90 V102" i={5} k="is-messing" />
      <L d="M350 120 H362 M350 270 H362 M356 120 V270" i={6} k="is-messing" />
      {/* Seitenansicht */}
      <L d="M380 120 H420 V240 H380 Z M384 240 L382 270 M416 240 L418 270" i={7} />
      <L d="M380 290 H420 M380 284 V296 M420 284 V296" i={8} k="is-zart" />
      <L d="M60 300 L80 300 L70 284 Z" i={9} k="is-zart" />
    </>
  ),
  zahnrad: () => (
    <>
      <g className="ob-hm-drehen is-langsam" style={{ transformOrigin: "200px 180px" }}>
        <L d={zahnradPfad(200, 180, 110, 18, 14)} i={0} />
        <O cx={200} cy={180} r={70} i={1} k="is-zart" />
        <O cx={200} cy={180} r={18} i={2} k="is-messing" />
      </g>
      <g className="ob-hm-drehen is-langsam is-gegen" style={{ transformOrigin: "352px 120px" }}>
        <L d={zahnradPfad(352, 120, 60, 10, 12)} i={3} />
        <O cx={352} cy={120} r={12} i={4} k="is-messing" />
      </g>
      <g className="ob-hm-drehen is-gegen" style={{ transformOrigin: "360px 270px" }}>
        <L d={zahnradPfad(360, 270, 46, 24, 6)} i={5} k="is-zart" />
        <O cx={360} cy={270} r={6} i={6} />
      </g>
    </>
  ),
  oberflaeche: () => (
    <>
      {[0, 1, 2, 3, 4].map((k) => (
        <L key={k} d={`M40 ${220 + k * 18} C140 ${200 + k * 18} 240 ${244 + k * 18} 440 ${214 + k * 18}`} i={k} k={k === 2 ? "is-messing" : "is-zart"} />
      ))}
      <L d="M300 60 H380 V96 H300 Z M380 72 H420 M300 78 L250 110 M326 96 L320 150 H350 L344 96" i={5} />
      <g className="ob-hm-spruehen">
        {Array.from({ length: 22 }, (_, k) => {
          const x = 250 - 10 - (k % 6) * 22 + ((k * 7) % 10);
          const y = 112 + Math.floor(k / 6) * 20 + ((k * 13) % 12);
          return <circle key={k} cx={x} cy={y} r={1.4} className="ob-hm-tropfen" style={{ animationDelay: `${1.6 + (k % 7) * 0.2}s` }} />;
        })}
      </g>
    </>
  ),
  palette: () => (
    <>
      {/* Palette isometrisch */}
      <L d="M80 260 L240 330 L420 250 L260 190 Z" i={0} />
      <L d="M80 260 V276 L240 346 L420 266 V250 M240 330 V346" i={1} k="is-zart" />
      {/* Kisten */}
      <g className="ob-hm-heben">
        <L d="M130 240 L230 284 L330 240 L230 200 Z M130 240 V170 L230 130 L330 170 V240 M230 200 V130 M130 170 L230 210 L330 170 M230 210 V284" i={2} />
        <L d="M180 150 L280 194 L340 168" i={3} k="is-zart" />
        <L d="M170 110 L230 136 L290 110 L230 86 Z M170 110 V70 L230 46 L290 70 V110 M230 86 V46 M170 70 L230 96 L290 70 M230 96 V136" i={4} />
        <L d="M178 254 V186 L278 144" i={5} k="is-messing" />
      </g>
    </>
  ),
  auto: () => (
    <>
      <L d="M50 230 V170 L110 110 H300 L380 160 L430 170 V230 Z" i={0} />
      <L d="M120 120 L90 166 H210 V120 Z M222 120 V166 H340 L294 120 Z" i={1} k="is-zart" />
      <L d="M50 200 H430" i={2} k="is-zart" />
      {[[130, 236], [350, 236]].map(([x, y], k) => (
        <g key={k} className="ob-hm-drehen is-rad" style={{ transformOrigin: `${x}px ${y}px` }}>
          <O cx={x} cy={y} r={30} i={3 + k} />
          <O cx={x} cy={y} r={12} i={4 + k} k="is-messing" />
          <L d={`M${x - 30} ${y} H${x + 30} M${x} ${y - 30} V${y + 30}`} i={5 + k} k="is-zart" />
        </g>
      ))}
      <path d="M0 290 H480" className="ob-hm-linie is-strasse" />
    </>
  ),
  handy: () => (
    <>
      <L d="M180 40 H300 Q316 40 316 56 V304 Q316 320 300 320 H180 Q164 320 164 304 V56 Q164 40 180 40 Z" i={0} />
      <L d="M220 58 H260" i={1} k="is-zart" />
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const x = 186 + (k % 3) * 38, y = 90 + Math.floor(k / 3) * 38;
        return <L key={k} d={`M${x} ${y} h28 v28 h-28 Z`} i={2 + k * 0.5} k={k === 1 ? "is-messing" : "is-zart"} />;
      })}
      <L d="M186 186 H296 M186 206 H270 M186 226 H284" i={5} k="is-zart" />
      <L d="M226 296 H254" i={6} />
      {[0, 1, 2].map((k) => (
        <g key={k} className="ob-hm-welle" style={{ animationDelay: `${1.6 + k * 0.6}s` }}>
          <path d={`M${350 + k * 16} ${120 - k * 14} A${70 + k * 30} ${70 + k * 30} 0 0 1 ${350 + k * 16} ${220 + k * 14}`} className="ob-hm-linie" />
        </g>
      ))}
    </>
  ),
  kacheln: () => (
    <>
      <L d="M50 50 H430 V310 H50 Z" i={0} />
      <L d="M50 82 H430" i={1} k="is-zart" />
      <L d="M50 82 V310 M130 82 V310" i={2} k="is-zart" />
      <L d="M66 106 H114 M66 128 H104 M66 150 H110" i={3} k="is-zart" />
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const x = 150 + (k % 3) * 92, y = 104 + Math.floor(k / 3) * 100;
        return (
          <g key={k} className={k === 4 ? "ob-hm-kachel" : undefined}>
            <L d={`M${x} ${y} h76 v84 h-76 Z`} i={4 + k * 0.4} k={k === 4 ? "is-messing" : ""} />
            <L d={`M${x + 12} ${y + 60} h40`} i={5 + k * 0.4} k="is-zart" />
          </g>
        );
      })}
    </>
  ),
  gerda: () => (
    <>
      <L d="M70 70 H300 Q316 70 316 86 V170 Q316 186 300 186 H150 L110 220 V186 H86 Q70 186 70 170 V86 Q70 70 86 70 Z" i={0} />
      <L d="M96 104 H280 M96 128 H250 M96 152 H210" i={1} k="is-zart" />
      <L d="M200 210 H394 Q410 210 410 226 V290 Q410 306 394 306 H384 V334 L350 306 H216 Q200 306 200 290 V226 Q200 210 216 210 Z" i={2} k="is-messing" />
      {[260, 300, 340].map((x, k) => (
        <circle key={x} cx={x} cy={258} r={4} className="ob-hm-tippen" style={{ animationDelay: `${1.8 + k * 0.2}s` }} />
      ))}
    </>
  ),
  rakete: () => (
    <>
      <path d="M40 330 C120 300 220 220 300 120" className="ob-hm-linie is-bahn" />
      <g className="ob-hm-schweben">
        <g transform="rotate(38 320 150)">
          <L d="M320 40 C352 64 368 100 366 146 L390 176 L384 216 L350 196 H290 L256 216 L250 176 L274 146 C272 100 288 64 320 40 Z" i={0} />
          <O cx={320} cy={110} r={16} i={1} k="is-messing" />
          <L d="M302 196 L320 236 L338 196" i={2} k="is-messing is-flamme" />
        </g>
      </g>
      <Funke x={110} y={80} s={8} />
      <Funke x={420} y={290} s={6} spaet={1.1} />
      <Funke x={200} y={60} s={5} spaet={2} />
    </>
  ),
  haken: () => (
    <>
      <O cx={240} cy={160} r={110} i={0} />
      <O cx={240} cy={160} r={130} i={1} k="is-zart" />
      <L d="M186 164 L224 202 L300 120" i={2} k="is-messing" />
      <L d="M120 320 C150 296 170 330 196 306 C214 290 226 318 250 304 C270 292 290 316 360 300" i={3} k="is-zart" />
    </>
  ),
};

export function FolieSymbol({ art }: { art: MotivArt }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`ob-hm ob-hm-${art}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">
      {MOTIVE[art]()}
    </svg>
  );
}

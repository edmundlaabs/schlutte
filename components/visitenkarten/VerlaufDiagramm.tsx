"use client";

import { useState } from "react";

type Punkt = { tag: string; aufrufe: number; kontakte: number };

function datum(iso: string): string {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
}

/**
 * Aufrufe im Zeitverlauf: eine Reihe, dünne Balken mit 4 px gerundetem Datenende, 2 px Abstand,
 * zurückhaltendes Raster, Tooltip je Balken (Trefferfläche = volle Spaltenhöhe).
 */
export function VerlaufDiagramm({ punkte, einheit }: { punkte: Punkt[]; einheit: "Tag" | "Woche" }) {
  const [aktiv, setAktiv] = useState<number | null>(null);
  const B = 720;
  const H = 220;
  const links = 36;
  const unten = 24;
  const oben = 8;
  const max = Math.max(1, ...punkte.map((p) => p.aufrufe));
  const schritt = Math.max(1, Math.ceil(max / 4));
  const yMax = schritt * 4;
  const breite = (B - links) / Math.max(1, punkte.length);
  const balken = Math.max(2, Math.min(12, breite - 2));
  const y = (v: number) => oben + (H - oben - unten) * (1 - v / yMax);
  const beschriftungJede = Math.ceil(punkte.length / 8);

  const p = aktiv != null ? punkte[aktiv] : null;
  return (
    <div style={{ position: "relative" }}>
      <svg className="vka-chart" viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`Aufrufe je ${einheit}`} onMouseLeave={() => setAktiv(null)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={links} x2={B} y1={y(i * schritt)} y2={y(i * schritt)} stroke="var(--border)" strokeWidth={1} />
            <text x={links - 6} y={y(i * schritt) + 4} textAnchor="end" fontSize={11} fill="var(--fg-muted)" fontFamily="var(--font-mono)">
              {i * schritt}
            </text>
          </g>
        ))}
        {punkte.map((pt, i) => {
          const x = links + i * breite + (breite - balken) / 2;
          const h = y(0) - y(pt.aufrufe);
          const r = Math.min(4, balken / 2, h);
          return (
            <g key={pt.tag}>
              {pt.aufrufe > 0 && (
                <path
                  d={`M${x},${y(0)} V${y(pt.aufrufe) + r} Q${x},${y(pt.aufrufe)} ${x + r},${y(pt.aufrufe)} H${x + balken - r} Q${x + balken},${y(pt.aufrufe)} ${x + balken},${y(pt.aufrufe) + r} V${y(0)} Z`}
                  fill="var(--vka-serie-1)"
                  opacity={aktiv == null || aktiv === i ? 1 : 0.45}
                />
              )}
              <rect
                x={links + i * breite}
                y={oben}
                width={breite}
                height={H - oben - unten}
                fill="transparent"
                onMouseEnter={() => setAktiv(i)}
                onFocus={() => setAktiv(i)}
                onBlur={() => setAktiv(null)}
                tabIndex={0}
                aria-label={`${einheit === "Woche" ? "Woche ab " : ""}${datum(pt.tag)}: ${pt.aufrufe} Aufrufe, ${pt.kontakte} gespeicherte Kontakte`}
              />
              {i % beschriftungJede === 0 && (
                <text x={links + i * breite + breite / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--fg-muted)" fontFamily="var(--font-mono)">
                  {datum(pt.tag).slice(0, 5)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={links} x2={B} y1={y(0)} y2={y(0)} stroke="var(--fg-muted)" strokeWidth={1} />
      </svg>
      {p && aktiv != null && (
        <div
          role="status"
          style={{
            position: "absolute",
            top: 0,
            left: `${Math.min(80, Math.max(0, ((links + aktiv * breite) / B) * 100 - 5))}%`,
            background: "var(--bg-raised)",
            border: "1px solid var(--border-strong)",
            padding: "8px 10px",
            fontFamily: "var(--font-sans)",
            fontSize: 13,
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}
        >
          <div style={{ color: "var(--fg-muted)", fontSize: 12 }}>
            {einheit === "Woche" ? "Woche ab " : ""}
            {datum(p.tag)}
          </div>
          <div>
            <b style={{ fontVariantNumeric: "tabular-nums" }}>{p.aufrufe}</b> Aufrufe
          </div>
          <div style={{ color: "var(--fg-muted)" }}>{p.kontakte} gespeicherte Kontakte</div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { parseAppKeys } from "@/lib/apps";
import { automatischeThemen, waehlbareThemen } from "@/lib/onboarding";
import { parseBereiche } from "@/lib/onboarding/typen";

const THEMEN = waehlbareThemen();
const GRUPPEN = Array.from(new Set(THEMEN.map((t) => t.gruppe)));
const TITEL = new Map(THEMEN.map((t) => [t.id, t.titel]));

/** Themen, die sich aus den aktuell angehakten Bereichen und Apps des Formulars ergeben. */
function ausFormular(form: HTMLFormElement | null | undefined): string[] {
  if (!form) return [];
  const daten = new FormData(form);
  return automatischeThemen({ bereiche: parseBereiche(daten.getAll("bereiche")), apps: parseAppKeys(daten.getAll("apps")) });
}

/**
 * Onboarding-Themen ab Kapitel 2 im Mitarbeiter-Formular: „automatisch“ (nach Bereichen und Apps, zeigt live, was
 * daraus wird) oder „selbst auswählen“ (Häkchen je Thema, beim Umschalten mit dem automatischen Stand vorbelegt).
 * Sendet themen_present, themen_modus und themen[] (actions.ts, themenFromForm).
 */
export function OnboardingThemen({ themen, spalteFehlt }: { themen: string[] | null | undefined; spalteFehlt: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [modus, setModus] = useState<"auto" | "eigen">(Array.isArray(themen) ? "eigen" : "auto");
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(themen ?? []));
  const [automatisch, setAutomatisch] = useState<string[]>([]);

  // Vorschau „automatisch“ folgt den Häkchen bei Bereichen und Apps
  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const neu = () => setAutomatisch(ausFormular(form));
    neu();
    form.addEventListener("change", neu);
    return () => form.removeEventListener("change", neu);
  }, []);

  const umschalten = (m: "auto" | "eigen") => {
    if (m === "eigen" && modus === "auto" && gewaehlt.size === 0) setGewaehlt(new Set(automatisch));
    setModus(m);
  };
  const kippen = (id: string) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      if (neu.has(id)) neu.delete(id);
      else neu.add(id);
      return neu;
    });

  const text = { fontFamily: "var(--font-sans)", fontSize: 14 } as const;
  const klein = { fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--fg-subtle)", maxWidth: 640 } as const;

  return (
    <div ref={box} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
      <input type="hidden" name="themen_present" value="1" />
      <input type="hidden" name="themen_modus" value={modus} />
      <span style={{ ...text, fontSize: 13, color: "var(--fg-muted)" }}>Themen ab Kapitel 2</span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 24px" }}>
        {(
          [
            ["auto", "Automatisch nach Bereichen und Apps"],
            ["eigen", "Selbst auswählen"],
          ] as const
        ).map(([m, label]) => (
          <label key={m} style={{ ...text, display: "flex", alignItems: "center", gap: 10, minHeight: 44, cursor: "pointer" }}>
            <input type="radio" name="themen_modus_wahl" checked={modus === m} onChange={() => umschalten(m)} />
            <span>{label}</span>
          </label>
        ))}
      </div>

      {modus === "auto" ? (
        <span style={klein}>
          {automatisch.length > 0
            ? `Zurzeit: ${automatisch.map((id) => TITEL.get(id)).join(", ")}.`
            : "Zurzeit keine Themen – ohne Bereich und ohne App entfällt „Mein Bereich“, es kommen nur die Schlutte-Grundlagen."}
        </span>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "4px 24px" }}>
          {GRUPPEN.map((g) => (
            <div key={g} style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)", margin: "10px 0 2px" }}
              >
                {g}
              </span>
              {THEMEN.filter((t) => t.gruppe === g).map((t) => (
                <label key={t.id} style={{ ...text, display: "flex", alignItems: "center", gap: 10, minHeight: 40, cursor: "pointer" }}>
                  <input type="checkbox" name="themen" value={t.id} checked={gewaehlt.has(t.id)} onChange={() => kippen(t.id)} />
                  <span>{t.titel}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
      <span style={klein}>
        Intro, Philosophie, Grundregeln und Qualität sind für alle gleich, die Schlutte-Grundlagen kommen immer. Eine
        eigene Auswahl ersetzt die Bereiche nur fürs Onboarding.
        {spalteFehlt && " Eigene Auswahl erst nach der Datenbank-Migration 20261218_onboarding_themen.sql."}
      </span>
    </div>
  );
}

"use client";

import { useState } from "react";
import { KontaktSeite, type KontaktDaten } from "@/components/visitenkarten/KontaktSeite";

// Wallet und NFC-Karte sind zurückgestellt und ausgeblendet.
type Ansicht = "kontakt" | "wallpaper";

const TABS: { key: Ansicht; label: string }[] = [
  { key: "kontakt", label: "Kontaktseite" },
  { key: "wallpaper", label: "Wallpaper" },
];

/**
 * Live-Vorschau rechts im Formular, mit Umschalter.
 * wallpaperSrc: Bild aus der Wallpaper-Route (gespeicherter Stand); null = Karte noch nicht angelegt.
 */
export function Vorschau({
  daten,
  fotoUrl,
  wallpaperSrc = null,
}: {
  daten: KontaktDaten;
  fotoUrl: string | null;
  wallpaperSrc?: string | null;
}) {
  const [ansicht, setAnsicht] = useState<Ansicht>("kontakt");
  return (
    <aside className="vka-vorschau" aria-label="Vorschau">
      <div className="vka-tabs" role="group" aria-label="Vorschau wählen">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={ansicht === t.key} onClick={() => setAnsicht(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {ansicht === "kontakt" ? (
        <div className="vka-telefon">
          <KontaktSeite daten={daten} fotoUrl={fotoUrl} vcardHref="#" vorschau />
        </div>
      ) : wallpaperSrc ? (
        <div className="vka-wallpaper">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wallpaperSrc} alt="Wallpaper-Vorschau" width={1290} height={2796} />
          <p className="vka-hinweis">Zeigt den gespeicherten Stand. Nach dem Speichern aktualisiert sich das Bild.</p>
        </div>
      ) : (
        <div className="vka-platzhalter">Das Wallpaper entsteht nach dem Anlegen der Karte.</div>
      )}
    </aside>
  );
}

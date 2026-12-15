"use client";

import { useState } from "react";
import { KontaktSeite, type KontaktDaten } from "@/components/visitenkarten/KontaktSeite";
import { NFC_AKTIV } from "@/lib/visitenkarten/url";

// Wallet ist zurückgestellt und ausgeblendet; die NFC-Karte ist eine eigene Phase (Schalter NFC_AKTIV).
type Ansicht = "kontakt" | "wallpaper" | "nfc";

const TABS: { key: Ansicht; label: string }[] = [
  { key: "kontakt", label: "Kontaktseite" },
  { key: "wallpaper", label: "Wallpaper" },
  ...(NFC_AKTIV ? [{ key: "nfc" as const, label: "NFC-Karte" }] : []),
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
      ) : ansicht === "nfc" ? (
        <div className="vka-platzhalter">
          Die NFC-Karte ist eine eigene Phase. Die NFC-Adresse (…?s=nfc) lässt sich schon kopieren und auf eine Karte schreiben; Aufrufe darüber zählt die Statistik getrennt. Das Druck-PDF der Karte folgt, sobald der Entwurf D entschieden ist.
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

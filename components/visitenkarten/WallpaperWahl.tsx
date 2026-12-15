"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { hintergrundAction, hintergrundLoeschenAction, wallpaperAction, type FormState } from "@/app/(app)/visitenkarten/actions";
import { createClient } from "@/lib/supabase/client";
import { BRANDS, type BrandKey } from "@/lib/visitenkarten/brands";
import { FINISHES, type FinishKey } from "@/lib/visitenkarten/finishes";

export type BibliotheksBild = { id: string; name: string; url: string | null };

/** Hintergrund für die Bibliothek im Browser verkleinern: max. 1440 × 3200 px (Android-Größe), JPEG. */
async function verkleinere(datei: File): Promise<Blob> {
  const bild = await createImageBitmap(datei).catch(() => {
    throw new Error("Das Bild lässt sich nicht lesen. Bitte JPEG oder PNG verwenden.");
  });
  const f = Math.min(1, 1440 / bild.width, 3200 / bild.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bild.width * f);
  canvas.height = Math.round(bild.height * f);
  canvas.getContext("2d")!.drawImage(bild, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fehler) =>
    canvas.toBlob((b) => (b ? ok(b) : fehler(new Error("Bild konnte nicht umgewandelt werden."))), "image/jpeg", 0.9)
  );
}

/**
 * F – Wallpaper-Hintergrund: höllental wählt eines der sieben Finishes (Farbfelder mit Namen),
 * dazu für alle Brands die gemeinsame Bibliothek. Schrift-, QR- und Logofarbe stellt die App
 * immer auf den besten Kontrast; der QR-Code steht frei.
 */
export function WallpaperWahl({
  karteId,
  brand,
  finish,
  hintergrundId,
  bibliothek,
  melde,
}: {
  karteId: string;
  brand: BrandKey;
  finish: FinishKey;
  hintergrundId: string | null;
  bibliothek: BibliotheksBild[];
  melde: (m: FormState) => void;
}) {
  const router = useRouter();
  const [laeuft, starte] = useTransition();
  const hoellental = brand === "hoellental";

  function fuehreAus(f: () => Promise<FormState>) {
    starte(async () => {
      melde(await f());
      router.refresh();
    });
  }

  function ladeHoch(datei: File | undefined) {
    if (!datei) return;
    starte(async () => {
      try {
        if (datei.size > 25 * 1024 * 1024) throw new Error("Die Datei ist größer als 25 MB.");
        const blob = await verkleinere(datei);
        const pfad = `hintergruende/${crypto.randomUUID()}.jpg`;
        const { error } = await createClient().storage.from("visitenkarten").upload(pfad, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw new Error(`Hochladen fehlgeschlagen: ${error.message}`);
        melde(await hintergrundAction(karteId, datei.name.replace(/\.[^.]+$/, ""), pfad));
        router.refresh();
      } catch (e) {
        melde({ fehler: e instanceof Error ? e.message : "Hochladen fehlgeschlagen." });
      }
    });
  }

  function loesche(b: BibliotheksBild) {
    if (!window.confirm(`„${b.name}“ aus der Bibliothek löschen?\n\nKarten mit diesem Hintergrund bekommen wieder ihr Finish bzw. die Farbe des Brands.`)) return;
    fuehreAus(() => hintergrundLoeschenAction(karteId, b.id));
  }

  return (
    <section className="vka-gruppe" aria-label="Wallpaper">
      <p className="vka-legende">Wallpaper</p>

      {hoellental && (
        <div className="vka-finishes" role="radiogroup" aria-label="Finish">
          {FINISHES.map((f) => {
            const an = !hintergrundId && f.id === finish;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={an}
                className={`vka-finish${an ? " an" : ""}`}
                onClick={() => fuehreAus(() => wallpaperAction(karteId, { finish: f.id }))}
                disabled={laeuft}
              >
                <span className="vka-finish-feld" style={{ background: f.hex }} aria-hidden="true" />
                <span>{f.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {!hoellental && (
        <div className="vka-finishes" role="radiogroup" aria-label="Hintergrund">
          <button
            type="button"
            role="radio"
            aria-checked={!hintergrundId}
            className={`vka-finish${!hintergrundId ? " an" : ""}`}
            onClick={() => fuehreAus(() => wallpaperAction(karteId, { brand: true }))}
            disabled={laeuft}
          >
            <span className="vka-finish-feld" style={{ background: BRANDS[brand].farben.grund }} aria-hidden="true" />
            <span>Farbe des Brands</span>
          </button>
        </div>
      )}

      <p className="vka-legende" style={{ marginTop: 4 }}>
        Bibliothek (für alle Karten)
      </p>
      {bibliothek.length > 0 ? (
        <div className="vka-bibliothek" role="radiogroup" aria-label="Hintergrund aus der Bibliothek">
          {bibliothek.map((b) => {
            const an = b.id === hintergrundId;
            return (
              <div key={b.id} className={`vka-bib${an ? " an" : ""}`}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={an}
                  aria-label={b.name}
                  className="vka-bib-bild"
                  onClick={() => fuehreAus(() => wallpaperAction(karteId, { hintergrundId: b.id }))}
                  disabled={laeuft}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {b.url ? <img src={b.url} alt="" /> : <span className="vka-bild-leer" />}
                </button>
                <span className="vka-bib-name" title={b.name}>
                  {b.name}
                </span>
                <button className="grb-btn grb-btn-ghost vka-bib-loeschen" type="button" onClick={() => loesche(b)} disabled={laeuft}>
                  Löschen
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="vka-hinweis">Noch keine Bilder in der Bibliothek.</p>
      )}
      <div className="vka-aktionen">
        <label className="grb-btn grb-btn-quiet">
          Bild zur Bibliothek hinzufügen
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => ladeHoch(e.target.files?.[0])} disabled={laeuft} />
        </label>
      </div>
      <p className="vka-hinweis">
        {hoellental ? "Die Lackfläche des Finishes füllt das Wallpaper randlos. " : ""}
        Ein Bild aus der Bibliothek ersetzt {hoellental ? "das Finish" : "die Farbe des Brands"}. Schrift, Logo und QR-Code stellt die App immer auf
        den besten Kontrast (fast schwarz oder weiß); der Code steht frei, ohne Fläche.
      </p>
      {laeuft && <p className="vka-hinweis">Bitte warten …</p>}
    </section>
  );
}

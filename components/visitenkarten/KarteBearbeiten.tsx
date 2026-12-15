"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { aktivAction, bildAction, slugAction, speichereKarteAction, type FormState } from "@/app/(app)/visitenkarten/actions";
import { createClient } from "@/lib/supabase/client";
import { BRANDS, type BrandKey } from "@/lib/visitenkarten/brands";
import { linkVon, type KartenLink } from "@/lib/visitenkarten/links";
import { istSlug } from "@/lib/visitenkarten/slug";
import { NFC_AKTIV, kartenUrl } from "@/lib/visitenkarten/url";
import { Vorschau } from "@/components/visitenkarten/Vorschau";
import { KartenFelder, leseLinksAusState, type FelderState } from "@/components/visitenkarten/KartenFelder";

export type BearbeitenDaten = {
  id: string;
  slug: string;
  brand: BrandKey;
  aktiv: boolean;
  position: string | null;
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  website: string | null;
  links: KartenLink[];
  fotoUrl: string | null;
  wallpaperUrl: string | null;
  /** Zeitstempel der letzten Änderung (frische Wallpaper-Vorschau) */
  stand: string;
  inhaber: {
    vorname: string;
    nachname: string;
    extern: boolean;
    notizen: string | null;
    einwilligungAm: string | null;
    andereKarten: { id: string; brand: BrandKey; aktiv: boolean }[];
  };
};

/** Bild im Browser verkleinern: Foto quadratisch 800 px, Hintergrund max. 1600 × 3000 px, als JPEG. */
async function verkleinere(datei: File, art: "foto" | "wallpaper"): Promise<Blob> {
  const bild = await createImageBitmap(datei).catch(() => {
    throw new Error("Das Bild lässt sich nicht lesen. Bitte JPEG oder PNG verwenden.");
  });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  if (art === "foto") {
    const s = Math.min(bild.width, bild.height);
    const ziel = Math.min(800, s);
    canvas.width = canvas.height = ziel;
    ctx.drawImage(bild, (bild.width - s) / 2, (bild.height - s) / 2, s, s, 0, 0, ziel, ziel);
  } else {
    const f = Math.min(1, 1600 / bild.width, 3000 / bild.height);
    canvas.width = Math.round(bild.width * f);
    canvas.height = Math.round(bild.height * f);
    ctx.drawImage(bild, 0, 0, canvas.width, canvas.height);
  }
  return new Promise((ok, fehler) =>
    canvas.toBlob((b) => (b ? ok(b) : fehler(new Error("Bild konnte nicht umgewandelt werden."))), "image/jpeg", art === "foto" ? 0.85 : 0.9)
  );
}

function datum(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

export function KarteBearbeiten({ d, neu }: { d: BearbeitenDaten; neu: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(speichereKarteAction.bind(null, d.id), null);
  const [meldung, setMeldung] = useState<FormState>(neu ? { ok: "Karte angelegt." } : null);
  const [laeuft, starte] = useTransition();
  const [vorname, setVorname] = useState(d.inhaber.vorname);
  const [nachname, setNachname] = useState(d.inhaber.nachname);
  const [einwilligung, setEinwilligung] = useState(Boolean(d.inhaber.einwilligungAm));
  const [felder, setFelder] = useState<FelderState>({
    position: d.position ?? "",
    telefon: d.telefon ?? "",
    mobil: d.mobil ?? "",
    email: d.email ?? "",
    website: d.website ?? "",
    instagram: linkVon(d.links, "instagram")?.url ?? "",
    linkedin: linkVon(d.links, "linkedin")?.url ?? "",
  });
  const [neuerSlug, setNeuerSlug] = useState(d.slug);
  const [kopiert, setKopiert] = useState<string | null>(null);

  const link = kartenUrl(d.slug);
  const nfc = kartenUrl(d.slug, "nfc");
  const b = BRANDS[d.brand];

  async function kopiere(text: string, was: string) {
    try {
      await navigator.clipboard.writeText(text);
      setKopiert(was);
      setTimeout(() => setKopiert(null), 2000);
    } catch {
      window.prompt("Zum Kopieren markieren:", text);
    }
  }

  function aktiv(neuerWert: boolean) {
    if (!neuerWert && !window.confirm("Karte deaktivieren? Die Kontaktseite zeigt dann „Diese Karte ist nicht mehr aktiv“.")) return;
    starte(async () => {
      setMeldung(await aktivAction(d.id, neuerWert));
      router.refresh();
    });
  }

  function slugAendern() {
    const s = neuerSlug.trim().toLowerCase();
    if (!istSlug(s)) {
      setMeldung({ fehler: "Ungültige Adresse: nur Kleinbuchstaben, Ziffern und einzelne Bindestriche." });
      return;
    }
    if (
      !window.confirm(
        `Adresse wirklich ändern?\n\nAlt: /k/${d.slug}\nNeu: /k/${s}\n\nGedruckte QR-Codes, NFC-Karten und gespeicherte Kontakte zeigen danach ins Leere. Das lässt sich nicht automatisch weiterleiten.`
      )
    )
      return;
    starte(async () => {
      setMeldung(await slugAction(d.id, s));
      router.refresh();
    });
  }

  function ladeHoch(art: "foto" | "wallpaper", datei: File | undefined) {
    if (!datei) return;
    starte(async () => {
      try {
        if (datei.size > 25 * 1024 * 1024) throw new Error("Die Datei ist größer als 25 MB.");
        const blob = await verkleinere(datei, art);
        const pfad = `${art === "foto" ? "fotos" : "wallpaper"}/${d.id}/${Date.now()}.jpg`;
        const { error } = await createClient().storage.from("visitenkarten").upload(pfad, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw new Error(`Hochladen fehlgeschlagen: ${error.message}`);
        setMeldung(await bildAction(d.id, art, pfad));
        router.refresh();
      } catch (e) {
        setMeldung({ fehler: e instanceof Error ? e.message : "Hochladen fehlgeschlagen." });
      }
    });
  }

  function entferneBild(art: "foto" | "wallpaper") {
    if (!window.confirm(art === "foto" ? "Foto entfernen?" : "Wallpaper-Hintergrund entfernen?")) return;
    starte(async () => {
      setMeldung(await bildAction(d.id, art, null));
      router.refresh();
    });
  }

  const zeige = state ?? meldung;
  const externOhneEinwilligung = d.inhaber.extern && !einwilligung;

  return (
    <div className="vka-raster">
      <div className="vka-form">
        <section className="vka-gruppe" aria-label="Status und Adresse">
          <p className="vka-legende">Status</p>
          <div className="vka-aktionen" style={{ alignItems: "center" }}>
            <span className="vka-karte" style={{ minHeight: 0 }}>
              <span className={`vka-punkt${d.aktiv ? " an" : ""}`} aria-hidden="true" />
              <span>{d.aktiv ? "Aktiv – die Kontaktseite ist öffentlich erreichbar." : "Inaktiv – die Kontaktseite zeigt „nicht mehr aktiv“."}</span>
            </span>
          </div>
          <div className="vka-aktionen">
            {d.aktiv ? (
              <button className="grb-btn grb-btn-quiet" type="button" onClick={() => aktiv(false)} disabled={laeuft}>
                Karte deaktivieren
              </button>
            ) : (
              <button className="grb-btn grb-btn-primary" type="button" onClick={() => aktiv(true)} disabled={laeuft || externOhneEinwilligung}>
                Karte aktivieren
              </button>
            )}
          </div>
          {!d.aktiv && externOhneEinwilligung && (
            <p className="vka-hinweis">Externe Person: Erst die Einwilligung speichern, dann aktivieren.</p>
          )}

          <p className="vka-legende" style={{ marginTop: 12 }}>
            Adresse
          </p>
          <p className="vka-adresse">{link}</p>
          <div className="vka-aktionen">
            <button className="grb-btn grb-btn-quiet" type="button" onClick={() => kopiere(link, "link")}>
              {kopiert === "link" ? "Kopiert" : "Link kopieren"}
            </button>
            {NFC_AKTIV && (
              <button className="grb-btn grb-btn-quiet" type="button" onClick={() => kopiere(nfc, "nfc")}>
                {kopiert === "nfc" ? "Kopiert" : "NFC-Adresse kopieren"}
              </button>
            )}
            {d.aktiv && (
              <a className="grb-btn grb-btn-quiet" href={`/k/${d.slug}?vorschau=1`} target="_blank" rel="noreferrer">
                Kontaktseite öffnen
              </a>
            )}
          </div>

          <p className="vka-legende" style={{ marginTop: 12 }}>
            Dateien
          </p>
          <div className="vka-aktionen">
            <a className="grb-btn grb-btn-quiet" href={`/visitenkarten/karte/${d.id}/vcard`}>
              vCard
            </a>
            <a className="grb-btn grb-btn-quiet" href={`/visitenkarten/karte/${d.id}/qr?format=svg`}>
              QR als SVG (Druck)
            </a>
            <a className="grb-btn grb-btn-quiet" href={`/visitenkarten/karte/${d.id}/qr?format=png`}>
              QR als PNG
            </a>
            <a className="grb-btn grb-btn-quiet" href={`/visitenkarten/karte/${d.id}/wallpaper`}>
              Wallpaper (PNG)
            </a>
            {b.dunkel && (
              <a className="grb-btn grb-btn-ghost" href={`/visitenkarten/karte/${d.id}/wallpaper?hell=1`}>
                Wallpaper hell (Scanner-Test)
              </a>
            )}
          </div>
          <p className="vka-hinweis">Der QR-Code enthält {kartenUrl(d.slug, "qr")} – so zählt die Statistik Scans getrennt.</p>
        </section>

        <form action={action} className="vka-form">
          <fieldset className="vka-gruppe">
            <legend className="vka-legende">Karteninhaber{d.inhaber.extern ? " · Extern" : ""}</legend>
            <div className="vka-zeile">
              <label className="vka-feld">
                <span>Vorname</span>
                <input className="grb-input" name="vorname" value={vorname} onChange={(e) => setVorname(e.target.value)} required />
              </label>
              <label className="vka-feld">
                <span>Nachname</span>
                <input className="grb-input" name="nachname" value={nachname} onChange={(e) => setNachname(e.target.value)} required />
              </label>
            </div>
            {d.inhaber.andereKarten.length > 0 && (
              <p className="vka-hinweis">
                Der Name gilt auch für die Karten {d.inhaber.andereKarten.map((k) => BRANDS[k.brand].name).join(", ")}. Die Adressen bleiben gleich.
              </p>
            )}
            <label className="vka-check">
              <input type="checkbox" name="einwilligung" checked={einwilligung} onChange={(e) => setEinwilligung(e.target.checked)} />
              <span>
                Einwilligung liegt vor (Foto und Kontaktdaten auf der öffentlichen Kontaktseite)
                {d.inhaber.einwilligungAm && einwilligung ? ` – gespeichert am ${datum(d.inhaber.einwilligungAm)}` : ""}.
                {d.inhaber.extern && " Bei Externen Pflicht; ohne Einwilligung werden die Karten deaktiviert."}
              </span>
            </label>
            <label className="vka-feld">
              <span>Interne Notizen (nicht öffentlich)</span>
              <textarea className="grb-input" name="notizen" defaultValue={d.inhaber.notizen ?? ""} rows={3} />
            </label>
          </fieldset>

          <KartenFelder werte={felder} setze={setFelder} brand={d.brand} />

          {zeige?.fehler && (
            <p className="vka-fehler" role="alert">
              {zeige.fehler}
            </p>
          )}
          {zeige?.ok && !zeige.fehler && (
            <p className="vka-ok" role="status">
              {zeige.ok}
            </p>
          )}
          <div className="vka-aktionen">
            <button className="grb-btn grb-btn-primary" type="submit" disabled={pending}>
              {pending ? "Wird gespeichert …" : "Speichern"}
            </button>
          </div>
        </form>

        <section className="vka-gruppe" aria-label="Bilder">
          <p className="vka-legende">Bilder</p>
          <div className="vka-bild">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.fotoUrl ? <img src={d.fotoUrl} alt="Foto" /> : <span className="vka-bild-leer" />}
            <div className="vka-aktionen">
              <label className="grb-btn grb-btn-quiet">
                {d.fotoUrl ? "Foto ersetzen" : "Foto hochladen"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => ladeHoch("foto", e.target.files?.[0])} disabled={laeuft} />
              </label>
              {d.fotoUrl && (
                <button className="grb-btn grb-btn-ghost" type="button" onClick={() => entferneBild("foto")} disabled={laeuft}>
                  Entfernen
                </button>
              )}
            </div>
          </div>
          <div className="vka-bild">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.wallpaperUrl ? <img src={d.wallpaperUrl} alt="Wallpaper-Hintergrund" /> : <span className="vka-bild-leer" />}
            <div className="vka-aktionen">
              <label className="grb-btn grb-btn-quiet">
                {d.wallpaperUrl ? "Hintergrund ersetzen" : "Wallpaper-Hintergrund hochladen"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => ladeHoch("wallpaper", e.target.files?.[0])} disabled={laeuft} />
              </label>
              {d.wallpaperUrl && (
                <button className="grb-btn grb-btn-ghost" type="button" onClick={() => entferneBild("wallpaper")} disabled={laeuft}>
                  Entfernen
                </button>
              )}
            </div>
          </div>
          <p className="vka-hinweis">Foto wird quadratisch zugeschnitten (800 px). Ohne eigenen Hintergrund nimmt das Wallpaper das Standardbild des Brands.</p>
          {laeuft && <p className="vka-hinweis">Bitte warten …</p>}
        </section>

        <details className="vka-gruppe">
          <summary className="vka-legende" style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>
            Adresse ändern (nur im Ausnahmefall)
          </summary>
          <p className="vka-fehler">
            Achtung: Die Adresse steht auf gedruckten QR-Codes, NFC-Karten und in gespeicherten Kontakten. Nach einer Änderung zeigen sie ins Leere.
          </p>
          <label className="vka-feld">
            <span>Neue Adresse</span>
            <input className="grb-input" value={neuerSlug} onChange={(e) => setNeuerSlug(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <div className="vka-aktionen">
            <button className="grb-btn grb-btn-quiet" type="button" onClick={slugAendern} disabled={laeuft || neuerSlug.trim() === d.slug}>
              Adresse ändern
            </button>
          </div>
        </details>

        <p className="vka-hinweis">
          {b.name}: Logo, Schrift und Farben kommen fest aus dem Brand.
          {b.offen.length > 0 && ` Noch offen: ${b.offen.join(", ")}.`}
        </p>
      </div>

      <Vorschau
        daten={{
          brand: d.brand,
          vorname: vorname || "Vorname",
          nachname: nachname || "Nachname",
          position: felder.position || null,
          telefon: felder.telefon || null,
          mobil: felder.mobil || null,
          email: felder.email || null,
          website: felder.website || null,
          links: leseLinksAusState(felder),
        }}
        fotoUrl={d.fotoUrl}
        wallpaperSrc={`/visitenkarten/karte/${d.id}/wallpaper?inline=1&v=${encodeURIComponent(d.stand)}`}
      />
    </div>
  );
}

"use client";

import { useActionState, useMemo, useState } from "react";
import { neueKarteAction, type FormState } from "@/app/(app)/visitenkarten/actions";
import { BRAND_KEYS, BRANDS, type BrandKey } from "@/lib/visitenkarten/brands";
import { basisSlug } from "@/lib/visitenkarten/slug";
import { teileName } from "@/lib/mitarbeiter-name";
import { Vorschau } from "@/components/visitenkarten/Vorschau";
import { KartenFelder, leseLinksAusState, type FelderState } from "@/components/visitenkarten/KartenFelder";

export type MitarbeiterOption = { id: string; name: string; inhaberId: string | null; inhaberName: { vorname: string; nachname: string } | null; brands: BrandKey[] };
export type ExternOption = { id: string; name: string; vorname: string; nachname: string; brands: BrandKey[] };

const LEER: FelderState = { position: "", telefon: "", mobil: "", email: "", website: "", instagram: "", linkedin: "" };

/** F – Karte anlegen: Inhaber wählen (Mitarbeiter, vorhandene externe Person oder neue externe Person), dann Brand. */
export function NeueKarteFormular({
  mitarbeiter,
  externe,
  vorauswahl,
}: {
  mitarbeiter: MitarbeiterOption[];
  externe: ExternOption[];
  vorauswahl: { inhaber?: string; brand?: BrandKey };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(neueKarteAction, null);

  const startWahl = (() => {
    if (!vorauswahl.inhaber) return "";
    const m = mitarbeiter.find((x) => x.inhaberId === vorauswahl.inhaber);
    if (m) return `i:${m.inhaberId}`;
    if (externe.some((x) => x.id === vorauswahl.inhaber)) return `i:${vorauswahl.inhaber}`;
    return "";
  })();

  const [wahl, setWahl] = useState(startWahl);
  const [vorname, setVorname] = useState(() => namenZu(startWahl).vorname);
  const [nachname, setNachname] = useState(() => namenZu(startWahl).nachname);
  const [brand, setBrand] = useState<BrandKey | "">(vorauswahl.brand ?? "");
  const [felder, setFelder] = useState<FelderState>(LEER);
  const [einwilligung, setEinwilligung] = useState(false);

  function namenZu(w: string): { vorname: string; nachname: string } {
    if (w.startsWith("m:")) return teileName(mitarbeiter.find((x) => x.id === w.slice(2))?.name);
    if (w.startsWith("i:")) {
      const id = w.slice(2);
      const m = mitarbeiter.find((x) => x.inhaberId === id);
      if (m) return m.inhaberName ?? teileName(m.name);
      const x = externe.find((e) => e.id === id);
      return x ? { vorname: x.vorname, nachname: x.nachname } : { vorname: "", nachname: "" };
    }
    return { vorname: "", nachname: "" };
  }

  const gesperrt: BrandKey[] = useMemo(() => {
    if (wahl.startsWith("i:")) {
      const id = wahl.slice(2);
      return mitarbeiter.find((x) => x.inhaberId === id)?.brands ?? externe.find((x) => x.id === id)?.brands ?? [];
    }
    return [];
  }, [wahl, mitarbeiter, externe]);

  const vorhanden = wahl.startsWith("i:");
  const istExtern = wahl === "extern" || (vorhanden && externe.some((x) => x.id === wahl.slice(2)));
  const neuerInhaber = wahl === "extern" || wahl.startsWith("m:");
  const gueltigeBrand = brand && !gesperrt.includes(brand) ? brand : "";

  function waehle(w: string) {
    setWahl(w);
    const n = namenZu(w);
    setVorname(n.vorname);
    setNachname(n.nachname);
    if (brand && w.startsWith("i:")) {
      const id = w.slice(2);
      const belegt = mitarbeiter.find((x) => x.inhaberId === id)?.brands ?? externe.find((x) => x.id === id)?.brands ?? [];
      if (belegt.includes(brand)) setBrand("");
    }
  }

  const slugVorschau = gueltigeBrand && vorname && nachname ? basisSlug(vorname, nachname, gueltigeBrand) : null;
  const vorschauBrand: BrandKey = gueltigeBrand || "hoellental";

  return (
    <div className="vka-raster">
      <form action={action} className="vka-form">
        <fieldset className="vka-gruppe">
          <legend className="vka-legende">1 · Karteninhaber</legend>
          <label className="vka-feld">
            <span>Person</span>
            <select className="grb-input" name="inhaber" value={wahl} onChange={(e) => waehle(e.target.value)} required>
              <option value="">Bitte wählen</option>
              <optgroup label="Mitarbeiter">
                {mitarbeiter.map((m) => (
                  <option key={m.id} value={m.inhaberId ? `i:${m.inhaberId}` : `m:${m.id}`} disabled={m.brands.length === BRAND_KEYS.length}>
                    {m.name}
                    {m.brands.length ? ` (${m.brands.length} Karte${m.brands.length > 1 ? "n" : ""})` : ""}
                  </option>
                ))}
              </optgroup>
              {externe.length > 0 && (
                <optgroup label="Externe">
                  {externe.map((x) => (
                    <option key={x.id} value={`i:${x.id}`} disabled={x.brands.length === BRAND_KEYS.length}>
                      {x.name} (Extern)
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="extern">+ Externe Person anlegen</option>
            </select>
          </label>

          {wahl && (
            <div className="vka-zeile">
              <label className="vka-feld">
                <span>Vorname</span>
                <input className="grb-input" name="vorname" value={vorname} onChange={(e) => setVorname(e.target.value)} readOnly={vorhanden} required />
              </label>
              <label className="vka-feld">
                <span>Nachname</span>
                <input className="grb-input" name="nachname" value={nachname} onChange={(e) => setNachname(e.target.value)} readOnly={vorhanden} required />
              </label>
            </div>
          )}
          {vorhanden && <p className="vka-hinweis">Der Name gilt für alle Karten dieser Person und lässt sich auf einer ihrer Karten ändern.</p>}

          {neuerInhaber && (
            <label className="vka-check">
              <input type="checkbox" name="einwilligung" checked={einwilligung} onChange={(e) => setEinwilligung(e.target.checked)} />
              <span>
                Einwilligung liegt vor: Die Person ist einverstanden, dass Foto und Kontaktdaten auf der öffentlichen Kontaktseite erscheinen.
                Das Datum wird gespeichert.
                {wahl === "extern" && " Bei Externen Pflicht, sonst bleibt die Karte inaktiv."}
              </span>
            </label>
          )}
          {istExtern && vorhanden && <p className="vka-hinweis">Externe Person: Die Karte ist nur mit gespeicherter Einwilligung aktiv.</p>}
        </fieldset>

        <fieldset className="vka-gruppe" disabled={!wahl}>
          <legend className="vka-legende">2 · Brand</legend>
          <div className="vka-optionen">
            {BRAND_KEYS.map((b) => (
              <label key={b} className="vka-option">
                <input
                  type="radio"
                  name="brand"
                  value={b}
                  checked={gueltigeBrand === b}
                  disabled={gesperrt.includes(b)}
                  onChange={() => setBrand(b)}
                  required
                />
                {BRANDS[b].name}
                {gesperrt.includes(b) && " · hat schon eine Karte"}
              </label>
            ))}
          </div>
          {slugVorschau && (
            <p className="vka-hinweis">
              Adresse: <span className="vka-adresse">intern.grabner.design/k/{slugVorschau}</span>
              <br />
              Die Adresse wird beim Anlegen festgelegt und bleibt danach gleich, auch wenn sich der Name ändert. Gibt es sie schon, kommt -2, -3 … dazu.
            </p>
          )}
        </fieldset>

        <KartenFelder werte={felder} setze={setFelder} deaktiviert={!gueltigeBrand} brand={gueltigeBrand || null} />

        <p className="vka-hinweis">Foto und Wallpaper-Hintergrund lädst du nach dem Anlegen hoch.</p>

        {state?.fehler && (
          <p className="vka-fehler" role="alert">
            {state.fehler}
          </p>
        )}
        <div className="vka-aktionen">
          <button className="grb-btn grb-btn-primary" type="submit" disabled={pending || !gueltigeBrand || !vorname || !nachname}>
            {pending ? "Wird angelegt …" : "Karte anlegen"}
          </button>
        </div>
      </form>

      <Vorschau
        daten={{
          brand: vorschauBrand,
          vorname: vorname || "Vorname",
          nachname: nachname || "Nachname",
          position: felder.position || null,
          telefon: felder.telefon || null,
          mobil: felder.mobil || null,
          email: felder.email || null,
          website: felder.website || null,
          links: leseLinksAusState(felder),
        }}
        fotoUrl={null}
      />
    </div>
  );
}

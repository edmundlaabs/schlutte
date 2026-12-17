"use client";
/* eslint-disable @next/next/no-img-element -- Signed URLs (1 h) und blob:-Vorschauen; next/image bringt hier nichts. */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { aendereBehebungAction, behebeMitFotosAction, legeZweiteAbnahmeAn, type NachherFotoEingabe } from "@/app/(app)/abnahme/actions";
import {
  anzahlOffen, behebenFehlt, behebungFotoPfade, gruppiereBehebung, miniaturen, type AnsichtFoto, type BehebungPunkt, type BehebungZeile,
} from "@/lib/abnahme/behebung";
import { speicherZustand } from "@/lib/abnahme/speicher-zustand";
import { erzeugeFotoVarianten, type FotoVarianten } from "@/lib/abnahme/offline/images";
import { fotoFehlerAnzeige } from "@/lib/abnahme/foto-eingabe";
import { alsDatumEingabe, ausDatumEingabe, datumPlausibel } from "@/lib/abnahme/datum-eingabe";
import { OrdnerSymbol, ORDNER_LABEL, useFotoEingabe } from "./begehung/useFotoEingabe";
import { createClient } from "@/lib/supabase/client";
import { EntprelltInput } from "./EntprelltFeld";
import { BehebungGalerie } from "./BehebungGalerie";
import { useSpeicherSchlange, type Ergebnis } from "./useSpeicherSchlange";
import { starteVorgang } from "@/lib/fortschritt";
import { useWarteAnzeige } from "@/components/ui/useWarteAnzeige";
import { deDatum, type RegieVerweis } from "@/lib/abnahme/regie-maengel";
import type { Sprache } from "@/lib/abnahme/types";

/** Einstieg „Regiebericht aus Auswahl erstellen“ (1.18.0); null, solange der Regiebericht ausgeblendet ist. */
export type RegieEinstieg = {
  kommissionNr: string; kunde: string; sprache: Sprache; me: { id: string | null; name: string };
  /** Mangel (`abnahme_behebung.id`) → Regiebericht, in dem er schon steht. */
  verweise: Record<string, RegieVerweis>;
};

const ART: Record<BehebungPunkt["art"], string> = { mangel: "Mangel", fehlt: "fehlt", nicht_pruefbar: "nicht prüfbar" };
type Mitarbeiter = { id: string; name: string };
type NeuesFoto = { id: string; varianten: FotoVarianten; url: string };

const datum = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");

function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

/** Kleine Vorschaubilder (max. 3 + „+n“) einer Spalte. */
function Miniaturen({ titel, fotos }: { titel: string; fotos: AnsichtFoto[] }) {
  const { zeigen, mehr } = miniaturen(fotos);
  return (
    <div className="abn-beh-spalte">
      <span className="abn-beh-spalte-titel">{titel}</span>
      {fotos.length === 0 ? <span className="abn-beh-keine">–</span> : (
        <span className="abn-beh-minis">
          {zeigen.map((f) => (f.vorschau ? <img key={f.id} src={f.vorschau} alt="" loading="lazy" /> : <span key={f.id} className="abn-beh-mini-leer" />))}
          {mehr > 0 && <span className="abn-beh-mehr">+{mehr}</span>}
        </span>
      )}
    </div>
  );
}

/** Alle Fotos einer Spalte groß, als Galerie für die Lightbox. */
function Galerie({ titel, fotos, beschriftung }: { titel: string; fotos: AnsichtFoto[]; beschriftung: string }) {
  if (fotos.length === 0) return null;
  return (
    <div className="abn-beh-galerie-block">
      <h4>{titel} ({fotos.length})</h4>
      <div className="abn-beh-gal">
        {fotos.map((f, i) => (
          <a key={f.id} href={f.original ?? f.vorschau ?? "#"} data-pswp-width={f.breite || 1600} data-pswp-height={f.hoehe || 1200}
            data-caption={`${titel} · ${beschriftung} · Foto ${i + 1}`} target="_blank" rel="noreferrer">
            {f.vorschau ? <img src={f.vorschau} alt={`${titel}, Foto ${i + 1}`} loading="lazy" /> : <span className="abn-beh-mini-leer" />}
          </a>
        ))}
      </div>
    </div>
  );
}

/** Dialog „behoben“: Nachher-Foto(s) und „Behoben von“ sind Pflicht; nur online. */
function BehobenDialog({ zeile, mitarbeiter, meId, online, onAbbrechen, onFertig }: {
  zeile: BehebungZeile; mitarbeiter: Mitarbeiter[]; meId: string | null; online: boolean;
  onAbbrechen: () => void; onFertig: (behobenVon: string, fotos: NeuesFoto[], behobenAt: string) => void;
}) {
  const [fotos, setFotos] = useState<NeuesFoto[]>([]);
  const [heute] = useState(() => alsDatumEingabe(new Date()));
  const [am, setAm] = useState(heute);
  const [von, setVon] = useState(meId && mitarbeiter.some((m) => m.id === meId) ? meId : "");
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onAbbrechen();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onAbbrechen]);

  /** Kamera und Ordner: dieselbe Verarbeitung, je Datei einzeln (ein unlesbares Foto hält die übrigen nicht auf). */
  async function hinzufuegen(dateien: File[]) {
    if (!dateien.length) return;
    setLaeuft(true);
    setFehler("");
    const v = starteVorgang(dateien.length === 1 ? "Foto wird vorbereitet" : `${dateien.length} Fotos werden vorbereitet`, { dauerMs: 1500 * dateien.length });
    const neu: NeuesFoto[] = [];
    const fehlerListe: string[] = [];
    try {
      for (const [i, f] of dateien.entries()) {
        v.anteil(i, dateien.length, `Foto ${i + 1} von ${dateien.length}`);
        try {
          const varianten = await erzeugeFotoVarianten(f);
          neu.push({ id: crypto.randomUUID(), varianten, url: URL.createObjectURL(varianten.thumb) });
        } catch (e) {
          fehlerListe.push(fotoFehlerAnzeige(e));
        }
      }
      if (neu.length) setFotos((a) => [...a, ...neu]);
      if (fehlerListe.length) {
        v.fehler();
        setFehler(fehlerListe.join(" "));
      } else v.fertig();
    } finally {
      setLaeuft(false);
    }
  }
  // Kamera wie bisher direkt über das System (keine eigene Kameraansicht), dazu „Aus Ordner wählen“.
  const eingabe = useFotoEingabe((d) => void hinzufuegen(d), { overlay: false });

  function entfernen(id: string) {
    setFotos((a) => a.filter((f) => {
      if (f.id === id) URL.revokeObjectURL(f.url);
      return f.id !== id;
    }));
  }

  const amIso = ausDatumEingabe(am);
  const grund = behebenFehlt({ behobenVon: von, fotos }) ?? (amIso && datumPlausibel(amIso) ? null : "Bitte ein gültiges Datum wählen (nicht in der Zukunft).");
  return (
    <div className="abn-modal" role="dialog" aria-modal="true" aria-labelledby="abn-beh-dialog-titel" onMouseDown={(e) => e.target === e.currentTarget && onAbbrechen()}>
      <div className="abn-modal-card">
        <h2 id="abn-beh-dialog-titel" className="aus-h2">Als behoben markieren</h2>
        <p className="aus-muted">{[zeile.raum, zeile.titel].filter(Boolean).join(" · ")}</p>
        {!online && <p className="aus-field-error" role="alert">Keine Verbindung: „behoben“ lässt sich nur online setzen, weil die Fotos sofort hochgeladen werden.</p>}

        <div className="aus-field">
          <span className="aus-label">Nachher-Foto (Pflicht, mehrere möglich)</span>
          <div className="abn-beh-foto-wege">
            <button type="button" className="aus-btn aus-btn-secondary abn-beh-kamera" disabled={laeuft} onClick={eingabe.kamera}>
              {laeuft ? "Foto wird vorbereitet …" : fotos.length ? "Weiteres Foto aufnehmen" : "Foto aufnehmen"}
            </button>
            <button type="button" className="aus-btn aus-btn-secondary abn-beh-ordner" disabled={laeuft} onClick={eingabe.ordner}>
              <OrdnerSymbol groesse={18} />
              {ORDNER_LABEL}
            </button>
            {eingabe.eingaben}
          </div>
          {fotos.length > 0 && (
            <ul className="abn-beh-neu">
              {fotos.map((f, i) => (
                <li key={f.id}>
                  <img src={f.url} alt={`Nachher-Foto ${i + 1}`} />
                  <button type="button" className="abn-chip-weg" aria-label={`Nachher-Foto ${i + 1} entfernen`} onClick={() => entfernen(f.id)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="aus-field">
          <span className="aus-label">Behoben am</span>
          <input className="aus-input abn-beh-datum" type="date" max={heute} value={am} onChange={(e) => setAm(e.target.value)} />
        </label>

        <label className="aus-field">
          <span className="aus-label">Behoben von (Pflicht)</span>
          <select className="aus-select" value={von} onChange={(e) => setVon(e.target.value)}>
            <option value="">Bitte wählen</option>
            {mitarbeiter.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>

        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
        <div className="aus-actions abn-modal-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={onAbbrechen}>Abbrechen</button>
          <button type="button" className="aus-btn aus-btn-primary" disabled={Boolean(grund) || laeuft || !online} title={grund ?? undefined}
            onClick={() => amIso && onFertig(von, fotos, amIso)}>
            Behoben speichern
          </button>
        </div>
      </div>
    </div>
  );
}

/** Lädt die drei Varianten eines Nachher-Fotos hoch (upsert: ein erneuter Versuch überschreibt nur sich selbst). */
async function ladeHoch(protokollId: string, f: NeuesFoto): Promise<Omit<NachherFotoEingabe, "id">> {
  const sb = createClient();
  const p = behebungFotoPfade(protokollId, f.id);
  const teile: [string, Blob][] = [[p.path, f.varianten.pdf.blob], [p.pathThumb, f.varianten.thumb], [p.pathOriginal, f.varianten.original]];
  for (const [pfad, blob] of teile) {
    const r = await sb.storage.from("abnahme").upload(pfad, blob, { contentType: "image/jpeg", upsert: true });
    if (r.error) throw new Error(`Foto-Upload: ${r.error.message}`);
  }
  return { ...p, breite: f.varianten.pdf.breite, hoehe: f.varianten.pdf.hoehe, aufgenommenAt: new Date().toISOString() };
}

/**
 * Mängelliste (1.12.0): gruppiert nach Verantwortlich (intern / extern / noch nicht zugeordnet). Jede Zeile zeigt
 * Vorher-Fotos (Mangel der Abnahme) und Nachher-Fotos als Miniaturen und klappt per Klick auf (alle Fotos groß,
 * Lightbox). „Behoben“ nur mit Nachher-Foto und Mitarbeiter. Alle Änderungen laufen über die Speicher-Warteschlange
 * mit dem schwebenden Knopf unten rechts. Daneben: „2. Abnahme“ – neues Protokoll nur mit den noch offenen Punkten.
 */
export function BehebungListe({ protokollId, kopf, zeilen: start, mitarbeiter, meId, nachherFehlt, folgeAbnahmen, regie }: {
  protokollId: string; kopf: string; zeilen: BehebungZeile[]; mitarbeiter: Mitarbeiter[]; meId: string | null; nachherFehlt: boolean;
  folgeAbnahmen: { id: string; status: string }[]; regie: RegieEinstieg | null;
}) {
  const router = useRouter();
  const [zeilen, setZeilen] = useState(start);
  const [fehler, setFehler] = useState("");
  const [filter, setFilter] = useState<"alle" | "intern" | "extern">("alle");
  const [auf, setAuf] = useState<Set<string>>(() => new Set());
  const [dialog, setDialog] = useState<BehebungZeile | null>(null);
  const [regieWahl, setRegieWahl] = useState<Set<string>>(() => new Set());
  const [regieLaeuft, setRegieLaeuft] = useState(false);
  const [pending, start_] = useTransition();
  useWarteAnzeige(pending, "Wird ausgeführt");
  const online = useOnline();
  const { einreihen, erneut, stand, fehlerTexte } = useSpeicherSchlange();
  const knopf = speicherZustand(stand);
  const gruppen = gruppiereBehebung(zeilen);
  const offen = anzahlOffen(zeilen);

  const setze = (key: string, patch: Partial<BehebungZeile>) => setZeilen((l) => l.map((x) => (x.punktKey === key ? { ...x, ...patch } : x)));
  const alsErgebnis = (r: { ok: boolean; error?: string }): Ergebnis => (r.ok ? { ok: true } : { ok: false, error: r.error ?? "Fehler" });

  function zuordnen(p: BehebungZeile, patch: { verantwortlich?: "intern" | "extern" | null; firma?: string }) {
    if (patch.verantwortlich !== undefined) {
      setze(p.punktKey, { verantwortlich: patch.verantwortlich, firma: patch.verantwortlich === "extern" ? p.firma : "" });
    }
    if (patch.firma !== undefined) setze(p.punktKey, { firma: patch.firma });
    const feld = patch.verantwortlich !== undefined ? "verantwortlich" : "firma";
    void einreihen(`${p.punktKey}|${feld}`, `${p.titel}: ${feld === "firma" ? "Gewerk/Firma" : "Verantwortlich"}`,
      async () => alsErgebnis(await aendereBehebungAction(protokollId, p.punktKey, patch)));
  }

  function behoben(p: BehebungZeile, behobenVon: string, fotos: NeuesFoto[], behobenAt: string) {
    setDialog(null);
    setze(p.punktKey, {
      behobenAt, behobenVon, behobenVonName: mitarbeiter.find((m) => m.id === behobenVon)?.name ?? "",
      nachher: fotos.map((f) => ({ id: f.id, vorschau: f.url, original: f.url, breite: f.varianten.pdf.breite, hoehe: f.varianten.pdf.hoehe })),
    });
    void einreihen(`${p.punktKey}|behoben`, `${p.titel}: behoben`, async () => {
      const v = starteVorgang(fotos.length === 1 ? "Nachher-Foto wird hochgeladen" : `${fotos.length} Nachher-Fotos werden hochgeladen`, { dauerMs: 3000 * Math.max(1, fotos.length) });
      try {
        const eingaben: NachherFotoEingabe[] = [];
        for (const [i, f] of fotos.entries()) {
          v.anteil(i * 0.9, fotos.length, `Foto ${i + 1} von ${fotos.length}`);
          eingaben.push({ id: f.id, ...(await ladeHoch(protokollId, f)) });
        }
        v.melde(90, "Wird gespeichert");
        const r = alsErgebnis(await behebeMitFotosAction(protokollId, p.punktKey, { behobenVon, fotos: eingaben, behobenAt }));
        if (r.ok) v.fertig();
        else v.fehler();
        return r;
      } catch (e) {
        v.fehler();
        throw e;
      }
    });
  }

  /** Datum „behoben“ nachträglich ändern (Uhrzeit bleibt, nur der Tag wechselt). */
  function behobenAm(p: BehebungZeile, wert: string) {
    const iso = ausDatumEingabe(wert, p.behobenAt);
    if (!iso || !datumPlausibel(iso)) return;
    setze(p.punktKey, { behobenAt: iso });
    void einreihen(`${p.punktKey}|behobenAm`, `${p.titel}: Datum behoben`,
      async () => alsErgebnis(await aendereBehebungAction(protokollId, p.punktKey, { behobenAt: iso })));
  }

  function zuruecknehmen(p: BehebungZeile) {
    if (!window.confirm(`„${p.titel}“ wieder als offen markieren?\n\nDie Nachher-Fotos bleiben gespeichert, werden aber nicht mehr angezeigt.`)) return;
    setze(p.punktKey, { behobenAt: null, behobenVon: null, behobenVonName: "", nachher: [] });
    void einreihen(`${p.punktKey}|behoben`, `${p.titel}: wieder offen`,
      async () => alsErgebnis(await aendereBehebungAction(protokollId, p.punktKey, { behoben: false })));
  }

  function umschalten(key: string) {
    setAuf((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }

  function regieWaehlen(id: string, an: boolean) {
    setRegieWahl((s) => {
      const n = new Set(s);
      if (an) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  /** Neuer Regiebericht mit den gewählten Mängeln als Zeilen; danach im Regie-Editor öffnen. Nur online. */
  async function regieErstellen() {
    if (!regie || regieLaeuft) return;
    const gewaehlt = zeilen.filter((z) => z.id && regieWahl.has(z.id) && !regie.verweise[z.id]);
    if (gewaehlt.length === 0) return;
    setFehler("");
    setRegieLaeuft(true);
    const v = starteVorgang("Regiebericht wird angelegt", { dauerMs: 4000 });
    try {
      const [{ legeRegieLokalAn }, { syncDokument }] = await Promise.all([import("@/lib/abnahme/offline/regie-neu"), import("@/lib/abnahme/offline/sync")]);
      const id = await legeRegieLokalAn({
        kommissionNr: regie.kommissionNr, kunde: regie.kunde, sprache: regie.sprache, me: regie.me,
        maengel: gewaehlt.map((z) => ({ id: z.id!, raum: z.raum, titel: z.titel, bemerkung: z.bemerkung, behobenAt: z.behobenAt })),
      });
      v.melde(30, "Wird gespeichert");
      const s = await syncDokument(id, v.bereich(30, 95));
      if (s.ok) v.fertig();
      else v.fehler(); // bleibt lokal gespeichert, der Editor synchronisiert erneut
      router.push(`/abnahme/begehung?id=${encodeURIComponent(id)}`);
    } catch (e) {
      v.fehler();
      setFehler(e instanceof Error ? e.message : "Regiebericht konnte nicht angelegt werden.");
      setRegieLaeuft(false);
    }
  }

  function folge() {
    setFehler("");
    start_(async () => {
      const r = await legeZweiteAbnahmeAn(protokollId, filter);
      if (!r.ok) return setFehler(r.error);
      router.push(`/abnahme/protokoll/${r.data.id}`);
    });
  }

  const zeile = (p: BehebungZeile) => {
    const istAuf = auf.has(p.punktKey);
    const ort = [p.raum, p.titel].filter(Boolean).join(" · ");
    return (
      <li key={p.punktKey} className={`aus-item abn-beh-punkt${p.behobenAt ? " is-behoben" : ""}${istAuf ? " is-auf" : ""}`}>
        <label className="abn-check" aria-label={`${p.titel} behoben`}>
          <input type="checkbox" checked={Boolean(p.behobenAt)} disabled={!p.behobenAt && nachherFehlt}
            onChange={(e) => (e.target.checked ? setDialog(p) : zuruecknehmen(p))} />
        </label>
        <button type="button" className="abn-beh-auf" aria-expanded={istAuf} onClick={() => umschalten(p.punktKey)}>
          <span className="abn-beh-text">
            <span className={p.art === "nicht_pruefbar" ? "abn-chip" : "abn-chip is-bad"}>{ART[p.art]}</span>{" "}
            <strong>{p.titel}</strong>
            <span className="aus-item-meta">{[p.raum, p.bemerkung, p.frist && `Frist ${p.frist}`].filter(Boolean).join(" · ")}</span>
            {p.behobenAt && <span className="aus-item-meta abn-beh-erledigt">Behoben {datum(p.behobenAt)}{p.behobenVonName && ` von ${p.behobenVonName}`}</span>}
          </span>
          <span className="abn-beh-spalten">
            <Miniaturen titel="Vorher" fotos={p.vorher} />
            <Miniaturen titel="Nachher" fotos={p.nachher} />
          </span>
          <span className="abn-beh-pfeil" aria-hidden="true">{istAuf ? "▴" : "▾"}</span>
        </button>
        <div className="abn-beh-zuordnung">
          {regie && p.id && (regie.verweise[p.id] ? (
            <Link className="abn-beh-regie" href={`/abnahme/regie/ansicht/${regie.verweise[p.id].id}`}>Regie: {deDatum(regie.verweise[p.id].datum)}</Link>
          ) : (
            <label className="abn-beh-regiewahl">
              <input type="checkbox" aria-label={`${p.titel}: für Regiebericht auswählen`} checked={regieWahl.has(p.id)} onChange={(e) => regieWaehlen(p.id!, e.target.checked)} />
              <span>für Regiebericht</span>
            </label>
          ))}
          <select className="aus-select" aria-label="Verantwortlich" value={p.verantwortlich ?? ""}
            onChange={(e) => zuordnen(p, { verantwortlich: (e.target.value || null) as "intern" | "extern" | null })}>
            {p.art === "nicht_pruefbar" && <option value="">nicht zugeordnet</option>}
            <option value="intern">intern (wir)</option>
            <option value="extern">extern</option>
          </select>
          {p.verantwortlich === "extern" && (
            <EntprelltInput className="aus-input" aria-label="Gewerk / Firma" placeholder="Gewerk / Firma, z. B. Elektriker, Maler" wert={p.firma} onWert={(v) => zuordnen(p, { firma: v })} />
          )}
          {p.verantwortlich === "extern" && p.firma && <span className="abn-nur-druck">{p.firma}</span>}
        </div>
        {istAuf && (
          <div className="abn-beh-details">
            <dl className="abn-beh-dl">
              <dt>Position</dt><dd>{ort || "–"}</dd>
              <dt>Art</dt><dd>{ART[p.art]}</dd>
              <dt>Bemerkung</dt><dd className="abn-beh-umbruch">{p.bemerkung || "–"}</dd>
              <dt>Frist</dt><dd>{p.frist || "–"}</dd>
              <dt>Verantwortlich</dt><dd>{p.verantwortlich === "extern" ? `extern${p.firma ? ` · ${p.firma}` : ""}` : p.verantwortlich === "intern" ? "intern (wir)" : "nicht zugeordnet"}</dd>
              {p.behobenAt && (
                <><dt>Behoben</dt><dd className="abn-beh-behoben-am">
                  <input className="aus-input abn-beh-datum abn-nicht-druck" type="date" aria-label={`Datum behoben: ${p.titel}`} max={alsDatumEingabe(new Date())}
                    value={alsDatumEingabe(p.behobenAt)} onChange={(e) => behobenAm(p, e.target.value)} />
                  <span className="abn-nur-druck">{datum(p.behobenAt)}</span>
                  {p.behobenVonName && ` von ${p.behobenVonName}`}
                </dd></>
              )}
            </dl>
            {p.vorher.length + p.nachher.length === 0 ? <p className="aus-muted">Keine Fotos zu diesem Punkt.</p> : (
              <div className="abn-beh-galerien">
                <Galerie titel="Vorher" fotos={p.vorher} beschriftung={ort} />
                <Galerie titel="Nachher" fotos={p.nachher} beschriftung={ort} />
              </div>
            )}
          </div>
        )}
        {/* Druck: alle Fotos je Zeile, Vorher und Nachher nebeneinander. */}
        {p.vorher.length + p.nachher.length > 0 && (
          <div className="abn-nur-druck abn-beh-druckfotos">
            {([["Vorher", p.vorher], ["Nachher", p.nachher]] as const).map(([t, fs]) => fs.length > 0 && (
              <div key={t}>
                <span className="abn-beh-spalte-titel">{t}</span>
                <div>{fs.map((f) => f.vorschau && <img key={f.id} src={f.vorschau} alt="" />)}</div>
              </div>
            ))}
          </div>
        )}
      </li>
    );
  };

  const gruppe = (titel: string, liste: BehebungZeile[], hinweis?: string) => (
    <section className="aus-card abn-beh-gruppe" key={titel}>
      <h2 className="aus-h2">{titel} ({liste.length})</h2>
      {hinweis && liste.length > 0 && <p className="aus-muted">{hinweis}</p>}
      {liste.length === 0 ? <p className="aus-muted">Keine Punkte.</p> : <ul className="aus-list">{liste.map(zeile)}</ul>}
    </section>
  );

  return (
    <BehebungGalerie>
      <div className="aus-card abn-beh-kopf">
        <p><strong>{offen}</strong> von {zeilen.length} Punkten noch offen.</p>
        <div className="aus-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={() => window.print()}>Mängelliste drucken / als PDF</button>
          <select className="aus-select" aria-label="Umfang der 2. Abnahme" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="alle">2. Abnahme: alle offenen Punkte</option>
            <option value="intern">2. Abnahme: nur intern</option>
            <option value="extern">2. Abnahme: nur extern</option>
          </select>
          <button type="button" className="aus-btn aus-btn-primary" disabled={pending || offen === 0} onClick={folge}>{pending ? "Wird angelegt …" : "2. Abnahme anlegen"}</button>
        </div>
        {folgeAbnahmen.length > 0 && (
          <p className="aus-muted">Bereits angelegt: {folgeAbnahmen.map((f, i) => (
            <span key={f.id}>{i > 0 && ", "}<Link href={`/abnahme/protokoll/${f.id}`}>2. Abnahme ({f.status === "abgeschlossen" ? "abgeschlossen" : "in Arbeit"})</Link></span>
          ))}</p>
        )}
        {nachherFehlt && <p className="aus-muted">„Behoben“ mit Nachher-Foto ist nach dem Datenbank-Update 1.12.0 möglich.</p>}
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
      </div>
      <p className="abn-nur-druck">{kopf}</p>
      {gruppe("Intern (wir)", gruppen.intern)}
      {gruppe("Extern", gruppen.extern)}
      {gruppe("Noch nicht zugeordnet", gruppen.offen, "Nicht prüfbare Punkte brauchen keine Zuordnung, bis sie geprüft werden können. Mängel sind automatisch intern; extern lässt sich je Punkt mit Gewerk/Firma eintragen.")}

      {regie && (
        <div className="aus-card abn-beh-regieleiste">
          <p>
            <strong>Regiebericht aus Auswahl:</strong> {regieWahl.size === 0 ? "Punkte über „für Regiebericht“ auswählen." : `${regieWahl.size} ${regieWahl.size === 1 ? "Punkt" : "Punkte"} ausgewählt.`}
          </p>
          <div className="aus-actions">
            {regieWahl.size > 0 && <button type="button" className="aus-btn aus-btn-quiet" onClick={() => setRegieWahl(new Set())}>Auswahl leeren</button>}
            <button type="button" className="aus-btn aus-btn-primary" disabled={regieWahl.size === 0 || !online || !regie.kommissionNr.trim() || regieLaeuft}
              onClick={() => void regieErstellen()}>{regieLaeuft ? "Wird angelegt …" : "Regiebericht aus Auswahl erstellen"}</button>
          </div>
          {!online && <p className="aus-muted">Nur mit Internet.</p>}
          {online && !regie.kommissionNr.trim() && <p className="aus-muted">Protokoll hat keine Kommission – ein Regiebericht braucht eine Kommissionsnummer.</p>}
        </div>
      )}

      {dialog && (
        <BehobenDialog zeile={dialog} mitarbeiter={mitarbeiter} meId={meId} online={online}
          onAbbrechen={() => setDialog(null)} onFertig={(von, fotos, am) => behoben(dialog, von, fotos, am)} />
      )}

      <div className="abn-speicher-wrap">
        {fehlerTexte.length > 0 && (
          <ul className="abn-speicher-fehler" role="alert">{fehlerTexte.map((t) => <li key={t}>{t}</li>)}</ul>
        )}
        <button type="button" className={`abn-speicher is-${knopf.art}`} disabled={!knopf.klickbar} aria-live="polite" onClick={() => void erneut()}>
          {knopf.art === "ruhig" && <span aria-hidden="true">✓ </span>}{knopf.text}
        </button>
      </div>
    </BehebungGalerie>
  );
}

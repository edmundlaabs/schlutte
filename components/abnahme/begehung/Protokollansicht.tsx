"use client";

import { kommissionAnzeige } from "@/lib/abnahme/kommission";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ladePruefpunktVorschlaegeLokal, ladeVorlagenLokal, useLokalesProtokoll } from "@/lib/abnahme/offline/store";
import { loescheBlob, speichereBlob } from "@/lib/abnahme/offline/db";
import { verarbeiteFoto, speichereFotoBlobs } from "@/lib/abnahme/offline/fotos";
import { neuerRaum } from "@/lib/abnahme/edit";
import {
  fortschritt, findeMangel, mangelArt, positionStatus, raeumeNachEtage, raumReihenfolge,
  raumAlleIo, relevantePositionen, setzeMangel, setzeStatus, setzeUnterschrift, type ItemRef, type MangelArt,
  loescheMangel, offenePunkte, naechsterOffenerPunkt, entfernePosition, entfernePruefpunkt, entferneRaum, entferneObjektFoto, fuegeObjektFotoHinzu, fuegePositionHinzu, fuegePruefpunktHinzu, aenderePositionDaten, verschiebePositionInRaum, objektFotosVon, duplizierePosition, maengelVon,
} from "@/lib/abnahme/logic";
import { STATUS_LABEL } from "@/lib/abnahme/logic";
import { hashFuer, nachbarView, viewAusHash, wischRichtung, type View } from "@/lib/abnahme/ansicht";
import { englischFuerPruefpunkt, pruefpunktVorschlaege, type HaeufigerPruefpunkt } from "@/lib/abnahme/pruefpunkt-tags";
import type { Position, ProtokollDoc, Raum, Vorlage } from "@/lib/abnahme/types";
import { SignaturePad } from "../SignaturePad";
import { BlobImg } from "./BlobImg";
import { MangelDialog } from "./MangelDialog";
import { EntprelltInput, EntprelltTextarea } from "../EntprelltFeld";
import { SpeicherHinweis } from "./SpeicherHinweis";
import { SyncBadge, useAutoSync } from "./SyncBadge";
import { AbschlussView } from "./AbschlussView";
import { WunschListe } from "./WunschListe";
import { PositionDialog } from "./PositionDialog";
import { OrdnerSymbol, ORDNER_LABEL, useFotoEingabe } from "./useFotoEingabe";

/** `mangelId`: bestimmten Mangel bearbeiten bzw. (neue ID) einen weiteren Mangel am selben Punkt anlegen. */
type MangelCtx = { ref: ItemRef; titel: string; art: MangelArt; mangelId?: string };
/** Rückruf für den Mangel-Dialog aus Listen/Zeilen. */
type OnMangel = (ref: ItemRef, titel: string, art: MangelArt, mangelId?: string) => void;
type SigCtx = {
  bezug: "schluss_kunde" | "schluss_mitarbeiter";
  bezugId: string | null;
  titel: string;
  rolle: string;
  name: string;
};

export function Protokollansicht({ id }: { id: string }) {
  const online = useAutoSync();
  const { eintrag, doc, laedt, aendere, aendereEintrag } = useLokalesProtokoll(id);
  const [view, setViewState] = useState<View>({ art: "uebersicht" });
  const [mangelCtx, setMangelCtx] = useState<MangelCtx | null>(null);
  const [sigCtx, setSigCtx] = useState<SigCtx | null>(null);
  const [posRaum, setPosRaum] = useState<string | null>(null);
  const [posBearbeiten, setPosBearbeiten] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState("");
  const [scrollZiel, setScrollZiel] = useState<string | null>(null);
  const gestartet = useRef(false);
  const [vorlagen, setVorlagen] = useState<Vorlage[]>([]);
  const [haeufig, setHaeufig] = useState<HaeufigerPruefpunkt[]>([]);
  useEffect(() => {
    void ladeVorlagenLokal().then(setVorlagen);
    void ladePruefpunktVorschlaegeLokal().then(setHaeufig);
  }, []);
  const vorschlaege = useMemo(() => (doc ? pruefpunktVorschlaege(doc, haeufig, vorlagen) : []), [doc, haeufig, vorlagen]);
  // Schlüssel der Raum-IDs: die Ansicht wird neu aufgelöst, wenn sich die Räume ändern (nicht bei jeder Textänderung).
  const raumIds = doc?.raeume.map((r) => r.id).join("|") ?? "";

  // Ansicht über den URL-Hash steuern (Zurück-Taste des Geräts bleibt in der Begehung). Räume werden über ihre ID
  // adressiert, nicht über den Index – Sync, Abgleich und Etagen-Gruppierung ändern die Reihenfolge.
  useEffect(() => {
    if (!raumIds && !doc) return;
    const raeume = raumIds ? raumIds.split("|").map((id) => ({ id })) : [];
    const lesen = () => {
      const v = viewAusHash(window.location.hash, raeume);
      setViewState(v);
      // Alte Index-Hashes (#raum-3) auf die ID umschreiben, damit sie stabil bleiben.
      const soll = hashFuer(v);
      if (v.art === "raum" && window.location.hash !== soll) window.history.replaceState(null, "", soll);
    };
    lesen();
    window.addEventListener("hashchange", lesen);
    return () => window.removeEventListener("hashchange", lesen);
  }, [raumIds, doc !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const setView = useCallback((v: View) => {
    window.location.hash = hashFuer(v) || "#";
  }, []);

  // Nach „Position hinzufügen“ zur neuen Position scrollen.
  useEffect(() => {
    if (!scrollZiel || !doc?.positionen.some((p) => p.id === scrollZiel)) return;
    const el = document.getElementById(`pos-${scrollZiel}`);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      queueMicrotask(() => setScrollZiel(null));
    }
  }, [scrollZiel, doc, view]);

  // Beginn der Begehung beim ersten Öffnen festhalten.
  useEffect(() => {
    if (doc && !doc.beginnAt && doc.status !== "abgeschlossen" && !gestartet.current) {
      gestartet.current = true;
      aendere((d) => ({ ...d, beginnAt: new Date().toISOString(), status: "in_arbeit" }));
    }
  }, [doc, aendere]);

  const gesperrt = doc?.status === "abgeschlossen";

  const setzeItem = useCallback(
    (ref: ItemRef, status: "io" | "nicht_pruefbar" | "offen") => {
      if (!doc) return;
      const r = setzeStatus(doc, ref, status);
      r.entfernteFotos.forEach((f) => void loescheBlob(f));
      aendere(() => r.doc);
    },
    [doc, aendere]
  );

  async function mangelSpeichern(ctx: MangelCtx, r: Parameters<React.ComponentProps<typeof MangelDialog>["onSave"]>[0]) {
    if (!doc) return;
    for (const f of r.neueFotos) {
      await speichereFotoBlobs(doc.id, f.id, f);
    }
    r.entfernteFotoIds.forEach((f) => void loescheBlob(f));
    aendere((d) => {
      const n = setzeMangel(d, ctx.ref, { id: ctx.mangelId, text: r.text, frist: r.frist, verantwortlich: r.verantwortlich, verantwortlichFirma: r.verantwortlichFirma }, ctx.art);
      const m = (ctx.mangelId ? n.maengel.find((x) => x.id === ctx.mangelId) : undefined) ?? findeMangel(n, ctx.ref)!;
      return {
        ...n,
        fotos: [
          ...n.fotos.filter((f) => !r.entfernteFotoIds.includes(f.id)),
          ...r.neueFotos.map((f) => ({ id: f.id, mangelId: m.id, path: null, breite: f.breite, hoehe: f.hoehe, aufgenommenAt: new Date().toISOString() })),
        ],
      };
    });
    setMangelCtx(null);
  }

  /** Mangel (oder „fehlt“) löschen, nach Rückfrage. Die Position geht auf „offen“; alle Zähler und das PDF folgen aus den Daten. */
  function mangelLoeschen(mangelId: string) {
    if (!doc) return;
    const m = doc.maengel.find((x) => x.id === mangelId);
    if (!m) return;
    const art = mangelArt(doc, m) === "fehlt" ? "Eintrag „fehlt“" : "Mangel";
    if (!window.confirm(`${art} „${m.text}“ wirklich löschen? Die Position wird wieder auf „offen“ gesetzt, Fotos des Eintrags werden gelöscht.`)) return;
    try {
      const r = loescheMangel(doc, mangelId);
      r.entfernteFotos.forEach((f) => void loescheBlob(f));
      aendere(() => r.doc);
    } catch (e) {
      setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
    }
  }

  /** Raum samt Positionen, Mängeln, Fotos und Unterschriften löschen (nach Rückfrage). */
  function raumLoeschen(raumId: string, zurueckZurUebersicht = false) {
    if (!doc) return;
    const raum = doc.raeume.find((r) => r.id === raumId);
    if (!raum) return;
    const n = doc.positionen.filter((p) => p.raumId === raum.id).length;
    if (!window.confirm(`Raum „${raum.name}“ mit ${n} Position${n === 1 ? "" : "en"} samt Mängeln, Fotos und Unterschriften löschen? Das lässt sich nicht rückgängig machen.`)) return;
    try {
      const r = entferneRaum(doc, raum.id);
      r.entfernteBilder.forEach((f) => void loescheBlob(f));
      aendere(() => r.doc);
      if (zurueckZurUebersicht) setView({ art: "uebersicht" });
    } catch (e) {
      setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
    }
  }
  function raumAendern(raumId: string, patch: Partial<Raum>) {
    aendere((d) => ({ ...d, raeume: d.raeume.map((r) => (r.id === raumId ? { ...r, ...patch } : r)) }));
  }
  /** Neuer Raum am Ende; liefert die ID, damit die Übersicht ihn gleich zum Benennen öffnen kann. */
  function raumNeu(): string {
    const id = crypto.randomUUID();
    aendere((d) => neuerRaum(d, "Neuer Raum", { id }).doc);
    return id;
  }

  /** Objektfotos (auch bei „i. O.“): komprimiert lokal speichern, der Sync lädt sie hoch. */
  async function objektFotosHinzu(positionId: string, dateien: File[], pruefpunktId: string | null = null) {
    if (!doc) return;
    setHinweis("");
    // Je Datei einzeln (Kamera wie Ordner): ein Foto, das sich nicht öffnen lässt, hält die übrigen nicht auf.
    const fehler: string[] = [];
    for (const datei of dateien) {
      try {
        const k = await verarbeiteFoto(datei);
        const fid = crypto.randomUUID();
        await speichereFotoBlobs(doc.id, fid, k);
        aendere((d) => fuegeObjektFotoHinzu(d, positionId, { id: fid, breite: k.breite, hoehe: k.hoehe }, pruefpunktId));
      } catch (e) {
        fehler.push(e instanceof Error ? e.message : "Das Foto konnte nicht gespeichert werden.");
      }
    }
    if (fehler.length) setHinweis(fehler.join(" "));
  }
  function objektFotoWeg(fotoId: string) {
    void loescheBlob(fotoId);
    aendere((d) => entferneObjektFoto(d, fotoId));
  }

  async function unterschriftSpeichern(ctx: SigCtx, r: { blob: Blob; name: string }) {
    if (!doc) return;
    const uid = crypto.randomUUID();
    await speichereBlob({ id: uid, docId: doc.id, art: "unterschrift", mime: "image/png", blob: r.blob, hochgeladen: false });
    let ersetzt: string | null = null;
    aendere((d) => {
      const s = setzeUnterschrift(d, { id: uid, bezug: ctx.bezug, bezugId: ctx.bezugId, name: r.name, rolle: ctx.rolle });
      ersetzt = s.ersetzt;
      return s.doc;
    });
    if (ersetzt) void loescheBlob(ersetzt);
    setSigCtx(null);
  }

  /** Fachlogik kann ablehnen (z. B. Mangel als Ganzes) – Hinweis zeigen statt Absturz. */
  function sicher(fn: (d: ProtokollDoc) => ProtokollDoc) {
    setHinweis("");
    aendere((d) => {
      try {
        return fn(d);
      } catch (e) {
        setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
        return d;
      }
    });
  }

  if (laedt) return <p className="aus-muted">Wird geladen …</p>;
  if (!eintrag || !doc) {
    return (
      <div className="aus-note" role="alert">
        <div className="aus-note-body">
          <p>Dieses Protokoll ist auf diesem Gerät nicht gespeichert.</p>
          <Link className="aus-btn aus-btn-secondary" href="/abnahme/begehung">Zur Liste</Link>
        </div>
      </div>
    );
  }

  const dialogMangel = mangelCtx ? (mangelCtx.mangelId ? doc.maengel.find((m) => m.id === mangelCtx.mangelId) : findeMangel(doc, mangelCtx.ref)) ?? null : null;
  const mangelDialog = mangelCtx && (
    <MangelDialog
      titel={mangelCtx.titel}
      art={mangelCtx.art}
      mangel={dialogMangel}
      fotos={dialogMangel ? doc.fotos.filter((f) => f.mangelId === dialogMangel.id) : []}
      komprimiere={(f) => verarbeiteFoto(f)}
      onCancel={() => setMangelCtx(null)}
      onSave={(r) => mangelSpeichern(mangelCtx, r)}
    />
  );
  const posDialog = posRaum && (
    <PositionDialog
      raumName={doc.raeume.find((r) => r.id === posRaum)?.name ?? ""}
      vorschlaege={vorschlaege}
      onCancel={() => setPosRaum(null)}
      onSave={(p) => {
        const raumId = posRaum;
        setHinweis("");
        try {
          const n = fuegePositionHinzu(doc, raumId, { ...p, pruefpunkte: p.pruefpunkte?.map((k) => ({ de: k.de, en: k.en || englischFuerPruefpunkt(k.de) })) });
          const neu = n.positionen[n.positionen.length - 1];
          aendere(() => n);
          // Die Ansicht bleibt auf diesem Raum (die ID wurde beim Öffnen festgehalten) und springt zur neuen Position.
          if (view.art !== "raum" || view.raumId !== raumId) setView({ art: "raum", raumId });
          setScrollZiel(neu.id);
        } catch (e) {
          setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
        }
        setPosRaum(null);
      }}
    />
  );
  const bearbeitetePos = posBearbeiten ? doc.positionen.find((p) => p.id === posBearbeiten) : undefined;
  const posEditDialog = bearbeitetePos && (
    <PositionDialog
      raumName={doc.raeume.find((r) => r.id === bearbeitetePos.raumId)?.name ?? ""}
      bestehend={bearbeitetePos}
      onCancel={() => setPosBearbeiten(null)}
      onSaveDaten={(daten) => {
        sicher((d) => aenderePositionDaten(d, bearbeitetePos.id, daten));
        setPosBearbeiten(null);
      }}
    />
  );
  const sigDialog = sigCtx && (
    <SignaturePad
      titel={sigCtx.titel}
      rolle={sigCtx.rolle}
      vorschlagName={sigCtx.name}
      onCancel={() => setSigCtx(null)}
      onSave={(r) => unterschriftSpeichern(sigCtx, r)}
    />
  );

  const kopf = (
    <header className="abn-bar">
      <div className="abn-bar-title">
        <div className="abn-bar-sub"><span className="aus-mono">{kommissionAnzeige(doc.kommissionNr, "de")}</span>{doc.titel ? ` · ${doc.titel}` : ""}</div>
        <div className="abn-bar-kunde">{doc.kunde}</div>
      </div>
      <SyncBadge eintrag={eintrag} online={online} />
    </header>
  );

  const gruppen = raeumeNachEtage(doc);
  const reihenfolge = raumReihenfolge(doc);
  const aktuellerRaum = view.art === "raum" ? doc.raeume.find((r) => r.id === view.raumId) : undefined;
  const offeneAnzahl = offenePunkte(doc).length;
  const dialogOffen = Boolean(mangelCtx || posRaum || posBearbeiten || sigCtx);

  const navigation = (
    <nav className="abn-nav" aria-label="Begehung">
      <div className="abn-nav-kopf">
        <button type="button" className={`abn-nav-btn${view.art === "uebersicht" ? " is-active" : ""}`} onClick={() => setView({ art: "uebersicht" })}>Übersicht</button>
        <button type="button" className={`abn-nav-btn${view.art === "wuensche" ? " is-active" : ""}`} onClick={() => setView({ art: "wuensche" })}>Nachträge ({doc.kundenwuensche?.length ?? 0})</button>
        {offeneAnzahl > 0 && (
          <button type="button" className={`abn-nav-btn${view.art === "offen" ? " is-active" : ""}`} onClick={() => setView({ art: "offen" })}>Offen ({offeneAnzahl})</button>
        )}
        <button type="button" className={`abn-nav-btn${view.art === "abschluss" ? " is-active" : ""}`} onClick={() => setView({ art: "abschluss" })}>
          {gesperrt ? "Dokument" : "Abschluss"}
        </button>
      </div>
      <div className="abn-nav-etagen">
        {gruppen.map((g) => (
          <div className="abn-nav-gruppe" role="group" aria-label={g.etage ?? "Ohne Etage"} key={g.key || "ohne"}>
            <span className="abn-nav-etage">{g.etage ?? "Ohne Etage"}</span>
            {g.raeume.map((r) => (
              <button key={r.id} type="button" className={`abn-nav-btn${view.art === "raum" && view.raumId === r.id ? " is-active" : ""}`} onClick={() => setView({ art: "raum", raumId: r.id })}>
                {r.name}
              </button>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );

  return (
    <div className="abn-begehung">
      {kopf}
      {gesperrt && (
        <div className="aus-note" role="status">
          <div className="aus-note-body"><p>Dieses Protokoll ist abgeschlossen und gesperrt. Änderungen nur über einen Nachtrag.</p></div>
        </div>
      )}
      {navigation}

      <SpeicherHinweis docId={doc.id} />
      {view.art === "uebersicht" && <Uebersicht doc={doc} gesperrt={gesperrt} onRaum={(raumId) => setView({ art: "raum", raumId })} onAbschluss={() => setView({ art: "abschluss" })} onOffen={() => setView({ art: "offen" })} onRaumAendern={raumAendern} onRaumLoeschen={(id) => raumLoeschen(id)} onRaumNeu={raumNeu} />}

      {view.art === "offen" && (
        <OffenListe doc={doc} gesperrt={gesperrt} onItem={setzeItem} onMangel={(ref, titel, art) => setMangelCtx({ ref, titel, art })} onZurueck={() => setView({ art: "uebersicht" })} />
      )}

      {view.art === "wuensche" && (
        <WunschListe doc={doc} gesperrt={gesperrt} onAendere={aendere} onZurueck={() => setView({ art: "uebersicht" })} />
      )}

      {aktuellerRaum && (
        <RaumSeite
          key={aktuellerRaum.id}
          doc={doc}
          vorschlaege={vorschlaege}
          raum={aktuellerRaum}
          gesperrt={gesperrt}
          dialogOffen={dialogOffen}
          erster={reihenfolge[0]?.id === aktuellerRaum.id}
          letzter={reihenfolge[reihenfolge.length - 1]?.id === aktuellerRaum.id}
          onItem={setzeItem}
          onNeuePosition={() => setPosRaum(aktuellerRaum.id)}
          onNeuerPunkt={(pid, text) => sicher((d) => fuegePruefpunktHinzu(d, pid, text, englischFuerPruefpunkt(text)))}
          onDuplizieren={(pid) => {
            setHinweis("");
            try {
              const r = duplizierePosition(doc, pid);
              aendere(() => r.doc);
              setScrollZiel(r.neuId);
              // Positionsdialog der Kopie öffnen (Titel/Menge anpassen).
              setPosBearbeiten(r.neuId);
            } catch (e) {
              setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
            }
          }}
          onPunktWeg={(pid, kid) => {
            const r = entfernePruefpunkt(doc, pid, kid);
            r.entfernteFotos.forEach((f) => void loescheBlob(f));
            aendere(() => r.doc);
          }}
          onPositionWeg={(pid) => {
            if (!window.confirm("Diese Position mit allen Prüfpunkten, Mängeln, Fotos und Unterschriften löschen?")) return;
            try {
              const r = entfernePosition(doc, pid);
              r.entfernteBilder.forEach((f) => void loescheBlob(f));
              aendere(() => r.doc);
            } catch (e) {
              setHinweis(e instanceof Error ? e.message : "Nicht möglich.");
            }
          }}
          onObjektFotos={objektFotosHinzu}
          onObjektFotoWeg={objektFotoWeg}
          onPositionBearbeiten={(pid) => setPosBearbeiten(pid)}
          onPositionVerschieben={(pid, richtung) => aendere((d) => verschiebePositionInRaum(d, pid, richtung))}
          onMangel={(ref, titel, art, mangelId) => setMangelCtx({ ref, titel, art, mangelId })}
          onMangelWeg={mangelLoeschen}
          onAlleIo={() => aendere((d) => raumAlleIo(d, aktuellerRaum.id))}
          onAlleIoZurueck={(refs) => aendere((d) => {
            // Nur Punkte zurücksetzen, die jetzt noch „i. O.“ sind (spätere Änderungen bleiben unberührt).
            let n = d;
            for (const ref of refs) {
              const p = n.positionen.find((x) => x.id === ref.positionId);
              const st = ref.pruefpunktId ? p?.pruefpunkte.find((k) => k.id === ref.pruefpunktId)?.status : p?.status;
              if (st === "io") n = setzeStatus(n, ref, "offen").doc;
            }
            return n;
          })}
          onWeiter={(ziel) => {
            if (ziel.raumId !== aktuellerRaum.id) setView({ art: "raum", raumId: ziel.raumId });
            setScrollZiel(ziel.positionId);
          }}
          onAbschluss={() => setView({ art: "abschluss" })}
          onRaumAendern={(patch) => aendere((d) => ({ ...d, raeume: d.raeume.map((r) => (r.id === aktuellerRaum.id ? { ...r, ...patch } : r)) }))}
          onRaumLoeschen={() => raumLoeschen(aktuellerRaum.id, true)}
          onBemerkung={(text) => aendere((d) => ({ ...d, raeume: d.raeume.map((r) => (r.id === aktuellerRaum.id ? { ...r, bemerkung: text } : r)) }))}
          onNavigiere={(schritt) => setView(nachbarView(reihenfolge, aktuellerRaum.id, schritt))}
        />
      )}

      {view.art === "abschluss" && (
        <AbschlussView
          eintrag={eintrag}
          online={online}
          onAendere={aendere}
          onAendereEintrag={aendereEintrag}
          onSign={(bezug, titel, rolle, name) => setSigCtx({ bezug, bezugId: null, titel, rolle, name })}
          onSpringe={(raumId, positionId) => { setView({ art: "raum", raumId }); setScrollZiel(positionId); }}
        />
      )}

      {hinweis && <p className="aus-field-error" role="alert">{hinweis}</p>}
      {mangelDialog}
      {posDialog}
      {posEditDialog}
      {sigDialog}
    </div>
  );
}

/** Alle noch nicht geprüften Punkte, nach Raum gruppiert; direkt abhakbar. Erledigte Punkte fallen aus der Liste. */
function OffenListe({
  doc, gesperrt, onItem, onMangel, onZurueck,
}: {
  doc: ProtokollDoc;
  gesperrt: boolean;
  onItem: (ref: ItemRef, status: "io" | "nicht_pruefbar" | "offen") => void;
  onMangel: (ref: ItemRef, titel: string, art: MangelArt) => void;
  onZurueck: () => void;
}) {
  const punkte = offenePunkte(doc);
  const raumIds = Array.from(new Set(punkte.map((p) => p.position.raumId)));
  return (
    <section className="abn-offenliste">
      <h2 className="aus-h2">Offene Punkte ({punkte.length})</h2>
      {punkte.length === 0 && <p className="aus-muted">Alles geprüft. Es gibt keine offenen Punkte mehr.</p>}
      {raumIds.map((rid) => {
        const raum = doc.raeume.find((r) => r.id === rid);
        return (
          <div className="aus-card" key={rid ?? "ohne"}>
            <h3 className="aus-card-title">{raum ? `${raum.etage ? `${raum.etage} · ` : ""}${raum.name}` : "Ohne Raum"}</h3>
            <ul className="abn-pruef">
              {punkte.filter((p) => p.position.raumId === rid).map((p) => {
                const titel = p.pruefpunkt ? `${p.position.titel} – ${p.pruefpunkt.textDe}` : p.position.titel;
                return (
                  <li key={`${p.ref.positionId}|${p.ref.pruefpunktId}`}>
                    <span className="abn-pruef-text"><span className="aus-mono">{p.position.nr}</span> {titel}</span>
                    <StatusKnoepfe
                      status="offen"
                      gesperrt={gesperrt}
                      onIo={() => onItem(p.ref, "io")}
                      onMangel={() => onMangel(p.ref, titel, "mangel")}
                      onFehlt={() => onMangel(p.ref, titel, "fehlt")}
                      onNicht={() => onItem(p.ref, "nicht_pruefbar")}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div className="aus-actions">
        <button type="button" className="aus-btn aus-btn-secondary aus-btn-lg" onClick={onZurueck}>← Übersicht</button>
      </div>
    </section>
  );
}

function Uebersicht({
  doc, gesperrt, onRaum, onAbschluss, onOffen, onRaumAendern, onRaumLoeschen, onRaumNeu,
}: {
  doc: ProtokollDoc;
  gesperrt: boolean;
  onRaum: (raumId: string) => void;
  onAbschluss: () => void;
  onOffen: () => void;
  onRaumAendern: (raumId: string, patch: Partial<Raum>) => void;
  onRaumLoeschen: (raumId: string) => void;
  onRaumNeu: () => string;
}) {
  // Raum in Bearbeitung: seine Etage zum Öffnen-Zeitpunkt bleibt für die Gruppierung stehen, bis „Fertig“. Sonst
  // wandert der Raum beim Tippen in „Etage“ in eine andere Etagen-Gruppe, die Box wird neu aufgebaut und der Cursor
  // springt ins Raumname-Feld.
  const [offen, setOffen] = useState<{ id: string; etage: string } | null>(null);
  const offenId = offen?.id ?? null;
  const setOffenId = (id: string | null) =>
    setOffen(id ? { id, etage: doc.raeume.find((r) => r.id === id)?.etage ?? "" } : null);
  const gesamt = fortschritt(relevantePositionen(doc));
  const gruppen = raeumeNachEtage(
    offen ? { ...doc, raeume: doc.raeume.map((r) => (r.id === offen.id ? { ...r, etage: offen.etage } : r)) } : doc,
  );
  return (
    <section className="abn-uebersicht">
      <div className="aus-card">
        <dl className="aus-kv">
          <dt>Kommission</dt><dd>{kommissionAnzeige(doc.kommissionNr, "de")}</dd>
          <dt>Kunde</dt><dd>{doc.kunde}</dd>
          {doc.projekt && (<><dt>Projekt</dt><dd>{doc.projekt}</dd></>)}
          {doc.ort && (<><dt>Ort</dt><dd>{doc.ort}</dd></>)}
          <dt>Mitarbeiter</dt><dd>{doc.mitarbeiterName}</dd>
        </dl>
        <FortschrittZeile f={gesamt} onOffen={onOffen} />
      </div>
      {gruppen.length === 0 && (
        <div className="aus-card">
          <p className="aus-muted">Dieses Protokoll hat noch keine Räume. {gesperrt ? "" : "Lege mit „+ Raum hinzufügen“ den ersten Raum an, danach Positionen und Prüfpunkte."}</p>
        </div>
      )}
      {gruppen.map((g) => {
        const fg = fortschritt(g.raeume.flatMap((r) => relevantePositionen(doc, r.id)));
        const titel = g.etage ?? "Ohne Etage";
        return (
          <section className="abn-etage" key={g.key || "ohne"} aria-label={titel}>
            <div className="abn-etage-kopf">
              <h2 className="abn-etage-titel">{titel}</h2>
              <FortschrittZeile f={fg} kompakt />
            </div>
            <ul className="abn-raumliste">
              {g.raeume.map((r) => {
                const f = fortschritt(relevantePositionen(doc, r.id));
                return (
                  <li key={r.id}>
                    <div className="abn-raumkarte-wrap">
                      <button type="button" className="abn-raumkarte" onClick={() => onRaum(r.id)}>
                        <span className="abn-raumname">{f.gesamt > 0 && f.offen === 0 && <span className="abn-haken" aria-label="vollständig geprüft">✓ </span>}{r.name}</span>
                        <FortschrittZeile f={f} kompakt />
                      </button>
                      {!gesperrt && (
                        <KartenMenue label={`Raum „${r.name}“ bearbeiten`} eintraege={[
                          { text: "Name / Etage ändern", onClick: () => setOffenId(r.id) },
                          { text: "Raum löschen", gefahr: true, onClick: () => onRaumLoeschen(r.id) },
                        ]} />
                      )}
                    </div>
                    {!gesperrt && (
                      offenId === r.id ? (
                        <div className="abn-raum-menue-body abn-raum-inline">
                          <label className="aus-field">
                            <span className="aus-label">Raumname</span>
                            <EntprelltInput className="aus-input" autoFocus wert={r.name} onWert={(v) => onRaumAendern(r.id, { name: v })} />
                          </label>
                          <label className="aus-field">
                            <span className="aus-label">Etage</span>
                            <EntprelltInput className="aus-input" wert={doc.raeume.find((x) => x.id === r.id)?.etage ?? ""} placeholder="EG, OG …" onWert={(v) => onRaumAendern(r.id, { etage: v })} />
                          </label>
                          <span className="abn-vorlage-zeile">
                            <button type="button" className="aus-btn aus-btn-primary aus-btn-sm" onClick={() => setOffenId(null)}>Fertig</button>
                            <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm abn-raum-loeschen" onClick={() => { setOffenId(null); onRaumLoeschen(r.id); }}>Raum löschen</button>
                          </span>
                        </div>
                      ) : null
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <div className="aus-actions">
        {!gesperrt && <button type="button" className="aus-btn aus-btn-secondary aus-btn-lg" onClick={() => setOffenId(onRaumNeu())}>+ Raum hinzufügen</button>}
        <button type="button" className="aus-btn aus-btn-primary aus-btn-lg" onClick={onAbschluss}>Zum Abschluss</button>
      </div>
    </section>
  );
}

/** Dünner Fortschrittsbalken „x von y geprüft“; Mangel-/fehlt-Zähler nur bei > 0 (rot). */
function FortschrittZeile({ f, kompakt, onOffen }: { f: ReturnType<typeof fortschritt>; kompakt?: boolean; onOffen?: () => void }) {
  const geprueft = f.gesamt - f.offen;
  const prozent = f.gesamt ? Math.round((geprueft / f.gesamt) * 100) : 0;
  const probleme = f.mangel + f.fehlt;
  return (
    <div className={kompakt ? "abn-fort is-compact" : "abn-fort"}>
      <div className="abn-balken" role="progressbar" aria-valuemin={0} aria-valuemax={f.gesamt} aria-valuenow={geprueft} aria-label={`${geprueft} von ${f.gesamt} geprüft`}>
        <span className="abn-balken-fuell" style={{ width: `${prozent}%` }} />
      </div>
      <div className="abn-fort-text">
        <span>{geprueft} von {f.gesamt} geprüft{f.nichtPruefbar > 0 ? ` · ${f.nichtPruefbar} nicht prüfbar` : ""}</span>
        {probleme > 0 && (
          <span className="abn-fort-rot">{f.mangel > 0 ? `${f.mangel} Mangel${f.mangel === 1 ? "" : "e"}` : ""}{f.mangel > 0 && f.fehlt > 0 ? " · " : ""}{f.fehlt > 0 ? `${f.fehlt} fehlt` : ""}</span>
        )}
        {onOffen && f.offen > 0 && (
          <button type="button" className="abn-chip abn-chip-knopf" onClick={onOffen} aria-label={`${f.offen} offene Punkte anzeigen`}>offen {f.offen} ›</button>
        )}
      </div>
    </div>
  );
}

/** „⋯“-Menü: schließt per Escape und Tipp außerhalb. */
function KartenMenue({ label, eintraege }: { label: string; eintraege: { text: string; onClick: () => void; disabled?: boolean; gefahr?: boolean }[] }) {
  const [offen, setOffen] = useState(false);
  const wurzel = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") setOffen(false); };
    const aussen = (e: PointerEvent) => { if (wurzel.current && !wurzel.current.contains(e.target as Node)) setOffen(false); };
    document.addEventListener("keydown", taste);
    document.addEventListener("pointerdown", aussen);
    return () => { document.removeEventListener("keydown", taste); document.removeEventListener("pointerdown", aussen); };
  }, [offen]);
  return (
    <span className="abn-menue" ref={wurzel}>
      <button type="button" className="abn-menue-btn" aria-haspopup="menu" aria-expanded={offen} aria-label={label} onClick={() => setOffen((o) => !o)}>⋯</button>
      {offen && (
        <ul className="abn-menue-liste" role="menu">
          {eintraege.map((e) => (
            <li key={e.text} role="none">
              <button type="button" role="menuitem" disabled={e.disabled} className={e.gefahr ? "is-gefahr" : undefined} onClick={() => { setOffen(false); e.onClick(); }}>{e.text}</button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/** Symbole der Statusknöpfe: Haken = i. O., Hammer = Mangel, Kreis mit Strich = fehlt, X = nicht prüfbar. */
function StatusIcon({ art }: { art: "io" | "mangel" | "fehlt" | "nicht" }) {
  const pfade =
    art === "io"
      ? ["M20 6 9 17l-5-5"]
      : art === "nicht"
        ? ["M18 6 6 18", "m6 6 12 12"]
        : art === "fehlt"
          ? ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M8 12h8"]
          : [
            "m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9",
            "m18 15 4-4",
            "m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5",
          ];
  return (
    <svg className="abn-st-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {pfade.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

const STATUS_TEXT = { io: "i. O.", mangel: "Mangel", fehlt: "fehlt", nicht: "nicht prüfbar" } as const;

function StatusKnoepfe({
  status, gesperrt, onIo, onMangel, onFehlt, onNicht, kompakt, klein,
}: { status: string; gesperrt: boolean; onIo: () => void; onMangel: () => void; onFehlt: () => void; onNicht: () => void; kompakt?: boolean; klein?: boolean }) {
  if (kompakt) {
    // Nur Symbole, verbunden in einem Rahmen; Text steckt in aria-label/title, der aktive Knopf trägt aria-pressed.
    const knopf = (art: keyof typeof STATUS_TEXT, aktiv: boolean, klick: () => void) => (
      <button
        type="button"
        disabled={gesperrt}
        className={`abn-st is-${art === "nicht" ? "nicht" : art}${aktiv ? " on" : ""}`}
        aria-label={STATUS_TEXT[art]}
        title={STATUS_TEXT[art]}
        aria-pressed={aktiv}
        onClick={klick}
      >
        <StatusIcon art={art} />
      </button>
    );
    return (
      <div className={`abn-status is-kompakt${klein ? " is-klein" : ""}`} role="group" aria-label="Status">
        {knopf("io", status === "io", onIo)}
        {knopf("mangel", status === "mangel", onMangel)}
        {knopf("fehlt", status === "fehlt", onFehlt)}
        {knopf("nicht", status === "nicht_pruefbar", onNicht)}
      </div>
    );
  }
  return (
    <div className="abn-status" role="group" aria-label="Status">
      <button type="button" disabled={gesperrt} className={`abn-st is-io${status === "io" ? " on" : ""}`} onClick={onIo}><StatusIcon art="io" />i. O.</button>
      <button type="button" disabled={gesperrt} className={`abn-st is-mangel${status === "mangel" ? " on" : ""}`} onClick={onMangel}><StatusIcon art="mangel" />Mangel</button>
      <button type="button" disabled={gesperrt} className={`abn-st is-fehlt${status === "fehlt" ? " on" : ""}`} onClick={onFehlt}><StatusIcon art="fehlt" />fehlt</button>
      <button type="button" disabled={gesperrt} className={`abn-st is-nicht${status === "nicht_pruefbar" ? " on" : ""}`} onClick={onNicht}><StatusIcon art="nicht" />nicht prüfbar</button>
    </div>
  );
}

function RaumSeite({
  doc, raum, gesperrt, dialogOffen, erster, letzter, onItem, onMangel, onMangelWeg, onAlleIo, onAlleIoZurueck, onWeiter, onAbschluss, onBemerkung, onNavigiere, vorschlaege,
  onObjektFotos, onObjektFotoWeg, onRaumAendern, onRaumLoeschen, onNeuePosition, onNeuerPunkt, onPunktWeg, onPositionWeg, onPositionBearbeiten, onPositionVerschieben, onDuplizieren,
}: {
  onObjektFotos: (positionId: string, dateien: File[], pruefpunktId?: string | null) => void;
  onDuplizieren: (positionId: string) => void;
  onObjektFotoWeg: (fotoId: string) => void;
  onRaumAendern: (patch: Partial<Raum>) => void;
  onRaumLoeschen: () => void;
  onPositionBearbeiten: (positionId: string) => void;
  onPositionVerschieben: (positionId: string, richtung: -1 | 1) => void;
  onNeuePosition: () => void;
  onNeuerPunkt: (positionId: string, text: string) => void;
  onPunktWeg: (positionId: string, pruefpunktId: string) => void;
  onPositionWeg: (positionId: string) => void;
  doc: ProtokollDoc;
  raum: Raum;
  gesperrt: boolean;
  /** Ein Dialog (Mangel, Position, Unterschrift) ist offen: Wischen ist dann deaktiviert. */
  dialogOffen: boolean;
  erster: boolean;
  letzter: boolean;
  onItem: (ref: ItemRef, status: "io" | "nicht_pruefbar" | "offen") => void;
  onMangel: OnMangel;
  onMangelWeg: (mangelId: string) => void;
  onAlleIo: () => void;
  onAlleIoZurueck: (refs: ItemRef[]) => void;
  onWeiter: (ziel: { raumId: string; positionId: string }) => void;
  onAbschluss: () => void;
  vorschlaege: string[];
  onBemerkung: (text: string) => void;
  /** -1 = vorheriger Raum / Übersicht, 1 = nächster Raum / Abschluss (in der angezeigten Etagen-Reihenfolge). */
  onNavigiere: (schritt: -1 | 1) => void;
}) {
  const positionen = useMemo(() => relevantePositionen(doc, raum.id), [doc, raum.id]);
  const f = fortschritt(positionen);
  // Wisch-Start. Wird bei jedem pointerdown zuerst zurückgesetzt und bei pointercancel/-leave verworfen: Beim Scrollen per
  // Touch feuert der Browser pointercancel statt pointerup – ein stehengebliebener Startpunkt ließ den nächsten Tipp
  // (z. B. „+ Position“) als Wischer zählen und sprang in einen anderen Raum.
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [bearbeiten, setBearbeiten] = useState(false);
  const [raumName, setRaumName] = useState(true);
  const [bemerkungOffen, setBemerkungOffen] = useState(false);
  const [rueck, setRueck] = useState<{ anzahl: number; refs: ItemRef[] } | null>(null);
  // Raumname kurz einblenden (Orientierung nach dem Raumwechsel); Rückgängig-Hinweis 6 s.
  useEffect(() => {
    const t = window.setTimeout(() => setRaumName(false), 2200);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!rueck) return;
    const t = window.setTimeout(() => setRueck(null), 6000);
    return () => window.clearTimeout(t);
  }, [rueck]);
  const weiter = naechsterOffenerPunkt(doc, raum.id);

  // Offene Punkte der Positionen dieses Raums (Grundlage für „Rest i. O. (n)“, n = offene Positionen).
  const offeneRefs = useMemo(() => {
    const refs: ItemRef[] = [];
    for (const p of positionen) {
      if (p.pruefpunkte.length === 0) { if (p.status === "offen") refs.push({ positionId: p.id, pruefpunktId: null }); }
      else for (const k of p.pruefpunkte) if (k.status === "offen") refs.push({ positionId: p.id, pruefpunktId: k.id });
    }
    return refs;
  }, [positionen]);
  const offenePositionen = new Set(offeneRefs.map((r) => r.positionId)).size;

  const zeigeBemerkung = gesperrt ? Boolean(raum.bemerkung) : Boolean(raum.bemerkung) || bemerkungOffen;

  return (
    <section
      className="abn-raum-seite"
      onPointerDown={(e) => {
        start.current = null;
        const ziel = e.target as HTMLElement;
        if (dialogOffen || e.pointerType === "mouse" || ziel.closest("button, input, textarea, select, summary, canvas, a, label")) return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerCancel={() => { start.current = null; }}
      onPointerLeave={() => { start.current = null; }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || s.id !== e.pointerId || dialogOffen) return;
        const r = wischRichtung(e.clientX - s.x, e.clientY - s.y);
        if (r !== 0) onNavigiere(r);
      }}
    >
      {raumName && <div className="abn-raumtoast" role="status">{raum.etage ? `${raum.etage} · ` : ""}{raum.name}</div>}
      <div className="abn-raum-kopf">
        <h2 className="aus-h2">{raum.etage ? `${raum.etage} · ` : ""}{raum.name}</h2>
        {!gesperrt && (
          <KartenMenue label="Raum bearbeiten" eintraege={[
            { text: "Raum umbenennen / Etage ändern", onClick: () => setBearbeiten(true) },
            { text: "Raum löschen", gefahr: true, onClick: onRaumLoeschen },
          ]} />
        )}
      </div>
      {!gesperrt && bearbeiten && (
        <div className="abn-raum-menue-body">
          <label className="aus-field">
            <span className="aus-label">Raumname</span>
            <EntprelltInput className="aus-input" autoFocus wert={raum.name} onWert={(v) => onRaumAendern({ name: v })} />
          </label>
          <label className="aus-field">
            <span className="aus-label">Etage</span>
            <EntprelltInput className="aus-input" wert={raum.etage} placeholder="EG, OG …" onWert={(v) => onRaumAendern({ etage: v })} />
          </label>
          <button type="button" className="aus-btn aus-btn-primary aus-btn-sm" onClick={() => setBearbeiten(false)}>Fertig</button>
        </div>
      )}
      <FortschrittZeile f={f} />
      {raum.materialText && (
        <details className="abn-material">
          <summary>Materialangaben</summary>
          <pre className="abn-pre">{raum.materialText}</pre>
        </details>
      )}

      {positionen.length === 0 && <p className="aus-muted">Keine abnahmerelevanten Positionen in diesem Raum.</p>}
      <ul className="abn-zeilen">
        {positionen.map((p, idx) => (
          <PositionZeile
            key={p.id}
            ersteImRaum={idx === 0}
            letzteImRaum={idx === positionen.length - 1}
            onBearbeiten={() => onPositionBearbeiten(p.id)}
            onVerschieben={(r) => onPositionVerschieben(p.id, r)}
            doc={doc}
            vorschlaege={vorschlaege}
            pos={p}
            gesperrt={gesperrt}
            onItem={onItem}
            onMangel={onMangel}
            onMangelWeg={onMangelWeg}
            onNeuerPunkt={(text) => onNeuerPunkt(p.id, text)}
            onPunktWeg={(kid) => onPunktWeg(p.id, kid)}
            onPositionWeg={() => onPositionWeg(p.id)}
            onObjektFotos={(dateien, kid) => onObjektFotos(p.id, dateien, kid ?? null)}
            onObjektFotoWeg={onObjektFotoWeg}
            onDuplizieren={() => onDuplizieren(p.id)}
          />
        ))}
      </ul>

      <div className="abn-listenende">
        {!gesperrt && (
          <div className="abn-listenende-links">
            <button type="button" className="abn-link-btn" onClick={onNeuePosition}>+ Position</button>
            {!zeigeBemerkung && <button type="button" className="abn-link-btn" onClick={() => setBemerkungOffen(true)}>+ Bemerkung zum Raum</button>}
          </div>
        )}
        {zeigeBemerkung && (
          <label className="aus-field">
            <span className="aus-label">Bemerkung zum Raum</span>
            <EntprelltTextarea className="aus-textarea" rows={3} autoFocus={bemerkungOffen && !raum.bemerkung} disabled={gesperrt} wert={raum.bemerkung} onWert={onBemerkung} />
          </label>
        )}
        <div className="abn-listenende-nav">
          <button type="button" className="abn-link-btn" onClick={() => onNavigiere(-1)}>← {erster ? "Übersicht" : "Zurück"}</button>
          {!letzter && <button type="button" className="abn-link-btn" onClick={() => onNavigiere(1)}>Nächster Raum →</button>}
        </div>
      </div>

      <div className="abn-fuss">
        {rueck && !gesperrt && (
          <p className="abn-rueck" role="status">
            {rueck.anzahl} Position{rueck.anzahl === 1 ? "" : "en"} auf i. O. gesetzt
            <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { onAlleIoZurueck(rueck.refs); setRueck(null); }}>Rückgängig</button>
          </p>
        )}
        <div className="abn-fuss-leiste">
          {gesperrt ? (
            <>
              <button type="button" className="aus-btn aus-btn-secondary" onClick={() => onNavigiere(-1)}>← {erster ? "Übersicht" : "Zurück"}</button>
              <button type="button" className="aus-btn aus-btn-primary abn-fuss-haupt" onClick={() => onNavigiere(1)}>{letzter ? "Zum Dokument →" : "Nächster Raum →"}</button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="aus-btn aus-btn-secondary"
                disabled={offenePositionen === 0}
                onClick={() => {
                  const refs = offeneRefs;
                  onAlleIo();
                  setRueck({ anzahl: offenePositionen, refs });
                }}
              >Rest i. O. ({offenePositionen})</button>
              <button type="button" className="aus-btn aus-btn-primary abn-fuss-haupt" onClick={() => (weiter ? onWeiter(weiter) : onAbschluss())}>
                {weiter ? "Nächster offener Punkt →" : "Zum Abschluss →"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Kamera-Knopf (52 px, klein 48 px) mit angesetztem Ordner-Knopf (44 px breit): Kamera bleibt ein Tipp, „Aus Ordner wählen“
 * öffnet Galerie/Dateien (ohne `capture`, sonst erzwingt Android die Kamera). Beide Wege liefern dieselben Dateien.
 */
function FotoKnopf({ farbe, onDateien, klein, label = "Foto aufnehmen" }: { farbe: "ok" | "pflicht" | "neutral"; onDateien: (d: File[]) => void; klein?: boolean; label?: string }) {
  const f = useFotoEingabe(onDateien);
  // „Foto aufnehmen“ → „Foto aus Ordner wählen“, „Foto zu „X“ aufnehmen“ → „Foto zu „X“ aus Ordner wählen“.
  const ordnerLabel = /aufnehmen$/.test(label) ? label.replace(/aufnehmen$/, "aus Ordner wählen") : `${label}: ${ORDNER_LABEL}`;
  return (
    <span className={`abn-cam-gruppe${klein ? " is-klein" : ""}`}>
      <span className={`abn-cam is-${farbe}${klein ? " is-klein" : ""}`}>
        <button type="button" className="abn-cam-knopf" aria-label={label} title={label} onClick={f.kamera}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></svg>
        </button>
      </span>
      <button type="button" className="abn-ordner-knopf" aria-label={ordnerLabel} title={ordnerLabel} onClick={f.ordner}>
        <OrdnerSymbol groesse={klein ? 18 : 20} />
      </button>
      {f.eingaben}
    </span>
  );
}

function PositionZeile({
  doc, vorschlaege, pos, gesperrt, onItem, onMangel, onMangelWeg, onNeuerPunkt, onPunktWeg, onPositionWeg, onObjektFotos, onObjektFotoWeg, ersteImRaum, letzteImRaum, onBearbeiten, onVerschieben, onDuplizieren,
}: {
  vorschlaege: string[];
  /** Fotos vom Objekt; mit `pruefpunktId` am Prüfpunkt, sonst an der Position. */
  onObjektFotos: (dateien: File[], pruefpunktId?: string | null) => void;
  onDuplizieren: () => void;
  onObjektFotoWeg: (fotoId: string) => void;
  ersteImRaum: boolean;
  letzteImRaum: boolean;
  onBearbeiten: () => void;
  onVerschieben: (richtung: -1 | 1) => void;
  onNeuerPunkt: (text: string) => void;
  onPunktWeg: (pruefpunktId: string) => void;
  onPositionWeg: () => void;
  doc: ProtokollDoc;
  pos: Position;
  gesperrt: boolean;
  onItem: (ref: ItemRef, status: "io" | "nicht_pruefbar" | "offen") => void;
  onMangel: OnMangel;
  onMangelWeg: (mangelId: string) => void;
}) {
  const status = positionStatus(pos);
  const ganz: ItemRef = { positionId: pos.id, pruefpunktId: null };
  const mangelListe = doc.maengel.filter((m) => m.positionId === pos.id);
  const [neuerPunkt, setNeuerPunkt] = useState("");
  const [punktOffen, setPunktOffen] = useState(false);
  const [langOffen, setLangOffen] = useState(false);
  const objektFotos = objektFotosVon(doc, pos.id, null);
  const alleObjektFotos = objektFotosVon(doc, pos.id);
  const tags = vorschlaege.filter((t) => !pos.pruefpunkte.some((k) => k.textDe.trim().toLocaleLowerCase("de") === t.toLocaleLowerCase("de"))).slice(0, 16);
  const mitPunkten = pos.pruefpunkte.length > 0;
  const fotoFehlt = status === "io" && alleObjektFotos.length === 0;
  const fotoText = alleObjektFotos.length === 1 ? "Foto vorhanden" : alleObjektFotos.length > 1 ? `${alleObjektFotos.length} Fotos` : "";
  const unterzeile: React.ReactNode[] = [];
  if (fotoText) unterzeile.push(<span key="foto">{fotoText}</span>);
  else if (fotoFehlt) unterzeile.push(<span key="foto" className="abn-messing">Foto fehlt</span>);
  if (mitPunkten) unterzeile.push(<span key="pp">{pos.pruefpunkte.length} Prüfpunkt{pos.pruefpunkte.length === 1 ? "" : "e"}</span>);

  const menuEintraege = [
    { text: "Position bearbeiten", onClick: onBearbeiten },
    { text: "Prüfpunkt hinzufügen", onClick: () => setPunktOffen(true) },
    { text: "Duplizieren", onClick: onDuplizieren },
    { text: "Nach oben", onClick: () => onVerschieben(-1), disabled: ersteImRaum },
    { text: "Nach unten", onClick: () => onVerschieben(1), disabled: letzteImRaum },
    { text: "Position löschen", gefahr: true, onClick: onPositionWeg },
  ];

  return (
    <li id={`pos-${pos.id}`} className={`abn-zeile s-${status}${gesperrt ? " is-gesperrt" : ""}`}>
      <div className="abn-zeile-haupt">
        <div className="abn-zeile-text">
          <span className="abn-zeile-nr aus-mono">{pos.nr}</span>
          {pos.langtext ? (
            <button type="button" className="abn-zeile-titel is-knopf" aria-expanded={langOffen} onClick={() => setLangOffen((o) => !o)}>
              <span>{pos.titel}{pos.kulanz && <span className="abn-kulanz-label"> · Kulanz</span>}</span>
              <svg className={`abn-chevron${langOffen ? " is-offen" : ""}`} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          ) : (
            <div className="abn-zeile-titel">{pos.titel}{pos.kulanz && <span className="abn-kulanz-label"> · Kulanz</span>}</div>
          )}
          {unterzeile.length > 0 && (
            <div className="abn-zeile-unter">
              {unterzeile.map((u, i) => <span key={i}>{i > 0 && <span aria-hidden="true"> · </span>}{u}</span>)}
            </div>
          )}
        </div>
        {!gesperrt && <FotoKnopf farbe={objektFotos.length > 0 ? "ok" : fotoFehlt ? "pflicht" : "neutral"} onDateien={onObjektFotos} />}
        <div className="abn-zeile-status">
          {mitPunkten ? (
            <span className={`abn-chip s-${status}`}>{STATUS_LABEL.de[status]}</span>
          ) : (
            <StatusKnoepfe
              kompakt
              status={pos.status}
              gesperrt={gesperrt}
              onIo={() => onItem(ganz, "io")}
              onMangel={() => onMangel(ganz, pos.titel, "mangel")}
              onFehlt={() => onMangel(ganz, pos.titel, "fehlt")}
              onNicht={() => onItem(ganz, "nicht_pruefbar")}
            />
          )}
        </div>
        {!gesperrt && (
          <div className="abn-zeile-menue">
            <KartenMenue label={`Position ${pos.nr} verwalten`} eintraege={menuEintraege} />
          </div>
        )}
      </div>

      {pos.langtext && langOffen && <pre className="abn-pre abn-zeile-lang">{pos.langtext}</pre>}

      {mitPunkten && (
        <ul className="abn-pp-liste">
          {pos.pruefpunkte.map((k) => {
            const ref: ItemRef = { positionId: pos.id, pruefpunktId: k.id };
            return (
              <li key={k.id} className={`abn-pp${k.status === "fehlt" ? " is-fehlt" : ""}`}>
                <span className="abn-pp-text">
                  {k.textDe}
                  {!gesperrt && (
                    <button type="button" className="abn-pp-weg" aria-label={`Prüfpunkt „${k.textDe}“ entfernen`} title="Prüfpunkt entfernen" onClick={() => {
                      // Nur nachfragen, wenn schon etwas erfasst wurde (Status gesetzt oder Mangel/Fotos vorhanden).
                      const belegt = k.status !== "offen" || mangelListe.some((m) => m.pruefpunktId === k.id);
                      if (belegt && !window.confirm(`Prüfpunkt „${k.textDe}“ samt Status, Mangel und Fotos entfernen?`)) return;
                      onPunktWeg(k.id);
                    }}>×</button>
                  )}
                </span>
                {!gesperrt && (
                  <FotoKnopf klein farbe={objektFotosVon(doc, pos.id, k.id).length > 0 ? "ok" : "neutral"} label={`Foto zu „${k.textDe}“ aufnehmen`} onDateien={(d) => onObjektFotos(d, k.id)} />
                )}
                <StatusKnoepfe
                  kompakt
                  klein
                  status={k.status}
                  gesperrt={gesperrt}
                  onIo={() => onItem(ref, "io")}
                  onMangel={() => onMangel(ref, `${pos.titel} – ${k.textDe}`, "mangel")}
                  onFehlt={() => onMangel(ref, `${pos.titel} – ${k.textDe}`, "fehlt")}
                  onNicht={() => onItem(ref, "nicht_pruefbar")}
                />
                {objektFotosVon(doc, pos.id, k.id).length > 0 && (
                  <div className="abn-pp-fotos">
                    {objektFotosVon(doc, pos.id, k.id).map((f) => (
                      <span className="abn-objektfoto-item" key={f.id}>
                        <BlobImg id={f.id} alt={`Foto ${k.textDe}`} className="abn-foto abn-mini" />
                        {!gesperrt && (
                          <button type="button" className="abn-objektfoto-weg" aria-label="Foto entfernen" title="Foto entfernen" onClick={() => onObjektFotoWeg(f.id)}>×</button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!gesperrt && punktOffen && (
        <div className="abn-punkt-neu">
          <input
            className="aus-input"
            autoFocus
            placeholder="Neuer Prüfpunkt …"
            value={neuerPunkt}
            onChange={(e) => setNeuerPunkt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && neuerPunkt.trim()) { onNeuerPunkt(neuerPunkt); setNeuerPunkt(""); setPunktOffen(false); }
              if (e.key === "Escape") { setNeuerPunkt(""); setPunktOffen(false); }
            }}
          />
          <button type="button" className="aus-btn aus-btn-secondary" disabled={!neuerPunkt.trim()} onClick={() => { onNeuerPunkt(neuerPunkt); setNeuerPunkt(""); setPunktOffen(false); }}>Hinzufügen</button>
          <button type="button" className="aus-btn aus-btn-quiet" onClick={() => { setNeuerPunkt(""); setPunktOffen(false); }}>Fertig</button>
          {tags.length > 0 && (
            <div className="abn-tags">
              {tags.map((t) => <button key={t} type="button" className="abn-tag" onClick={() => onNeuerPunkt(t)}>+ {t}</button>)}
            </div>
          )}
        </div>
      )}

      {objektFotos.length > 0 && (
        <div className="abn-zeile-fotos">
          {objektFotos.map((f) => (
            <span className="abn-objektfoto-item" key={f.id}>
              <BlobImg id={f.id} alt={`Foto ${pos.titel}`} className="abn-foto abn-mini" />
              {!gesperrt && (
                <button type="button" className="abn-objektfoto-weg" aria-label="Foto entfernen" title="Foto entfernen" onClick={() => onObjektFotoWeg(f.id)}>×</button>
              )}
            </span>
          ))}
        </div>
      )}

      {mangelListe.map((m, i) => {
        const art = mangelArt(doc, m);
        const fotos = doc.fotos.filter((f) => f.mangelId === m.id);
        const ref: ItemRef = { positionId: m.positionId!, pruefpunktId: m.pruefpunktId };
        const geschwister = maengelVon(doc, ref);
        const nr = geschwister.findIndex((x) => x.id === m.id) + 1;
        const punkt = m.pruefpunktId ? pos.pruefpunkte.find((k) => k.id === m.pruefpunktId) : undefined;
        const titel = punkt ? `${pos.titel} – ${punkt.textDe}` : pos.titel;
        // „+ weiterer Mangel“ nach dem letzten Mangel eines Punkts (nur bei Mangel, nicht bei „fehlt“).
        const letzterDesPunkts = !mangelListe.slice(i + 1).some((x) => x.pruefpunktId === m.pruefpunktId);
        return (
          <div key={m.id}>
            <div className={`abn-zeile-mangel${art === "fehlt" ? " is-fehlt" : ""}`}>
              {fotos.length > 0 && (
                <div className="abn-zeile-mangel-fotos">
                  {fotos.map((f) => <BlobImg key={f.id} id={f.id} alt="Foto zum Mangel" className="abn-foto abn-mini" />)}
                </div>
              )}
              <div className="abn-zeile-mangel-text">
                <p>
                  <strong>{art === "fehlt" ? "Fehlt" : geschwister.length > 1 ? `Mangel ${nr}:` : "Mangel:"}</strong>
                  {punkt && <span className="abn-zeile-mangel-punkt"> {punkt.textDe} ·</span>}
                  {art === "fehlt" && /^(fehlt|missing)$/i.test(m.text.trim()) ? "" : <> {m.text}</>}
                </p>
                {m.frist && <p className="abn-zeile-frist">Frist {m.frist}</p>}
              </div>
              {!gesperrt && (
                <div className="abn-zeile-mangel-aktion">
                  <button type="button" className="abn-text-link" onClick={() => onMangel(ref, titel, art, m.id)}>Bearbeiten</button>
                  <button type="button" className="abn-text-link is-dezent" onClick={() => onMangelWeg(m.id)}>{art === "fehlt" ? "Eintrag löschen" : "Mangel löschen"}</button>
                </div>
              )}
            </div>
            {!gesperrt && art === "mangel" && letzterDesPunkts && (
              <div className="abn-weiterer-mangel">
                <button type="button" className="abn-link-btn" onClick={() => onMangel(ref, titel, "mangel", crypto.randomUUID())}>+ weiterer Mangel</button>
              </div>
            )}
          </div>
        );
      })}
    </li>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { legeProtokollAn } from "@/app/(app)/abnahme/actions";
import { speichereProtokollVorlage } from "@/app/(app)/abnahme/vorlagen/actions";
import { KundeKommissionAuswahl } from "@/components/abnahme/KundeKommissionAuswahl";
import { StrukturEditor } from "@/components/abnahme/StrukturEditor";
import { leeresProtokoll } from "@/lib/abnahme/edit";
import { ladeEntwurf, loescheEntwurf, speichereEntwurf, type Entwurf } from "@/lib/abnahme/entwurf";
import { LEERE_AUSWAHL, wendeAuswahlAn, type KundeKommission } from "@/lib/abnahme/kommission";
import { ladeFuerBaustelle } from "@/lib/abnahme/offline/sync";
import { registriereAbnahmeSw } from "@/lib/abnahme/offline/sw-register";
import { fuegeVorlageEin, strukturAusDoc } from "@/lib/abnahme/protokoll-vorlagen";
import type { ProtokollDoc, ProtokollVorlage, Vorlage } from "@/lib/abnahme/types";
import { validiereNeuesProtokoll } from "@/lib/abnahme/validate";
import { formatDatumZeit } from "@/lib/abnahme/i18n";

type Mitarbeiter = { id: string | null; name: string };

const frisch = (m: Mitarbeiter): ProtokollDoc => leeresProtokoll({ id: crypto.randomUUID(), mitarbeiterId: m.id, mitarbeiterName: m.name });

/** Abnahmeprotokoll von Hand anlegen: Kunde/Kommission, Räume, Positionen, Prüfpunkte. */
export function ProtokollEditor({
  vorlagen,
  protokollVorlagen,
  mitarbeiter,
  nutzerKey,
  istAdmin,
  mitarbeiterListe,
}: {
  vorlagen: Vorlage[];
  protokollVorlagen: ProtokollVorlage[];
  mitarbeiter: Mitarbeiter;
  nutzerKey: string;
  istAdmin: boolean;
  /** Aktive Mitarbeiter zur Auswahl des durchführenden Mitarbeiters. */
  mitarbeiterListe: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [doc, setDoc] = useState<ProtokollDoc>(() => frisch(mitarbeiter));
  const [kk, setKk] = useState<KundeKommission>(LEERE_AUSWAHL);
  const [ausVorlage, setAusVorlage] = useState(false);
  const [gewaehlteVorlage, setGewaehlteVorlage] = useState("");
  const [vorlagenHinweise, setVorlagenHinweise] = useState<string[]>([]);
  const [vorlagenName, setVorlagenName] = useState("");
  const [vorlageMeldung, setVorlageMeldung] = useState("");
  const [vorlageBusy, setVorlageBusy] = useState(false);
  const [angebot, setAngebot] = useState<Entwurf | null>(null);
  const beruehrt = useRef(false);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const [fertig, setFertig] = useState<{ id: string; text: string } | null>(null);
  const [offlineSpeichern, setOfflineSpeichern] = useState(true);
  const [offline, setOffline] = useState<"" | "laeuft" | "ok" | string>("");

  // Gespeicherten Entwurf anbieten (erst nach dem Laden im Browser lesbar).
  useEffect(() => {
    queueMicrotask(() => {
      const e = ladeEntwurf(nutzerKey);
      if (e) setAngebot(e);
    });
  }, [nutzerKey]);

  // Entwurf nach jeder Änderung zwischenspeichern (500 ms Pause), nicht während das Angebot offen ist.
  useEffect(() => {
    if (!beruehrt.current || angebot || fertig) return;
    const t = setTimeout(() => speichereEntwurf(nutzerKey, { doc, kk, ausVorlage }), 500);
    return () => clearTimeout(t);
  }, [doc, kk, ausVorlage, angebot, fertig, nutzerKey]);

  const aendereDoc = (f: (d: ProtokollDoc) => ProtokollDoc) => {
    beruehrt.current = true;
    setDoc(f);
  };
  const aendereKk = (v: KundeKommission) => {
    beruehrt.current = true;
    setKk(v);
  };

  function wiederherstellen() {
    if (!angebot) return;
    beruehrt.current = true;
    setDoc({ ...angebot.doc, mitarbeiterId: mitarbeiter.id, mitarbeiterName: mitarbeiter.name });
    setKk(angebot.kk);
    setAusVorlage(angebot.ausVorlage);
    setAngebot(null);
  }
  function verwerfen(frage = true) {
    if (frage && !window.confirm("Eingaben verwerfen? Es wurde noch nichts angelegt.")) return;
    loescheEntwurf(nutzerKey);
    beruehrt.current = false;
    setAngebot(null);
    setDoc(frisch(mitarbeiter));
    setKk(LEERE_AUSWAHL);
    setAusVorlage(false);
    setVorlagenHinweise([]);
    setVorlageMeldung("");
    setFehler("");
    setFertig(null);
    setOffline("");
  }

  const aktiveVorlagen = protokollVorlagen.filter((v) => v.aktiv);

  function vorlageEinfuegen() {
    const v = protokollVorlagen.find((x) => x.id === gewaehlteVorlage);
    if (!v) return;
    const r = fuegeVorlageEin(doc, v, vorlagen);
    aendereDoc(() => r.doc);
    setAusVorlage(true);
    setVorlagenHinweise(r.hinweise);
    setVorlageMeldung(`Vorlage „${v.titelDe}“ eingefügt. Alles lässt sich jetzt noch ändern.`);
  }

  async function alsVorlageSpeichern() {
    const name = vorlagenName.trim();
    if (!name) return;
    setVorlageBusy(true);
    setVorlageMeldung("");
    const res = await speichereProtokollVorlage({
      titelDe: name, titelEn: name, beschreibung: "", aktiv: true,
      sort: (protokollVorlagen.at(-1)?.sort ?? 0) + 10,
      raeume: strukturAusDoc(doc, vorlagen),
    });
    setVorlageBusy(false);
    if (res.ok) {
      setVorlagenName("");
      setVorlageMeldung(`Als Vorlage „${name}“ gespeichert (nur Struktur, ohne Kunden- und Kommissionsdaten).`);
      router.refresh();
    } else setVorlageMeldung(res.error);
  }

  const probleme = validiereNeuesProtokoll(doc, kk);

  async function anlegen() {
    if (probleme.length || busy) return;
    setBusy(true);
    setFehler("");
    try {
      const res = await legeProtokollAn(wendeAuswahlAn(doc, kk), { kommission: kk.modus, quelle: ausVorlage ? "vorlage" : "manuell" });
      if (!res.ok) throw new Error(res.error);
      loescheEntwurf(nutzerKey);
      setFertig({ id: res.data.id, text: `${kk.modus === "ohne" ? "Ohne Kommission" : `Kommission ${kk.nr}`} · ${kk.kunde}` });
      if (offlineSpeichern) {
        setOffline("laeuft");
        await registriereAbnahmeSw();
        const l = await ladeFuerBaustelle("abnahme", res.data.id);
        setOffline(l.ok ? "ok" : l.error);
      }
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Anlegen fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  /** Erneut für die Baustelle laden; erst bei Erfolg geht es in die Begehung (sonst wäre sie offline leer). */
  async function nochmalLaden(dokId: string) {
    setOffline("laeuft");
    await registriereAbnahmeSw();
    const l = await ladeFuerBaustelle("abnahme", dokId);
    setOffline(l.ok ? "ok" : l.error);
    if (l.ok) window.location.href = `/abnahme/begehung?id=${dokId}`;
  }

  if (fertig) {
    return (
      <div className="aus-card abn-done">
        <h2 className="aus-h2">Protokoll angelegt</h2>
        <p>{fertig.text}.</p>
        {offline === "laeuft" && <p className="aus-muted">Wird für die Baustelle auf diesem Gerät gespeichert …</p>}
        {offline === "ok" && <p className="aus-field-ok" role="status">Auf diesem Gerät offline gespeichert. Die Begehung funktioniert jetzt auch ohne Internet.</p>}
        {offline !== "" && offline !== "laeuft" && offline !== "ok" && (
          <p className="aus-field-error" role="alert">Nicht offline gespeichert: {offline} Auf dem Tablet unter „Begehung“ mit „Für Baustelle laden“ holen.</p>
        )}
        {offline === "" && <p className="aus-muted">Auf dem Tablet unter „Begehung“ mit „Für Baustelle laden“ holen.</p>}
        <div className="aus-actions">
          {offline === "ok" ? (
            <Link className="aus-btn aus-btn-primary" href={`/abnahme/begehung?id=${fertig.id}`}>Zur Begehung</Link>
          ) : (
            <button type="button" className="aus-btn aus-btn-primary" disabled={offline === "laeuft"} onClick={() => void nochmalLaden(fertig.id)}>
              {offline === "laeuft" ? "Wird geladen …" : "Für Baustelle laden"}
            </button>
          )}
          <Link className="aus-btn aus-btn-secondary" href="/abnahme">Zur Ablage</Link>
          <button type="button" className="aus-btn aus-btn-quiet" onClick={() => verwerfen(false)}>Weiteres Protokoll anlegen</button>
        </div>
      </div>
    );
  }

  return (
    <div className="abn-import">
      {angebot && (
        <div className="aus-note" role="status">
          <div className="aus-note-body">
            <p className="aus-note-title">Gespeicherter Entwurf gefunden</p>
            <p>
              Vom {formatDatumZeit(angebot.savedAt, "de")}: {angebot.kk.kunde || "ohne Kunde"}, {angebot.doc.raeume.length} Raum/Räume,{" "}
              {angebot.doc.positionen.length} Position(en).
            </p>
            <div className="aus-actions">
              <button type="button" className="aus-btn aus-btn-primary" onClick={wiederherstellen}>Wiederherstellen</button>
              <button type="button" className="aus-btn aus-btn-quiet" onClick={() => verwerfen(false)}>Verwerfen</button>
            </div>
          </div>
        </div>
      )}

      <section className="aus-card">
        <h2 className="aus-h2">1 · Kunde, Kommission und Kopf</h2>
        <KundeKommissionAuswahl value={kk} onChange={aendereKk} />
        <div className="aus-grid abn-kopf">
          <label className="aus-field">
            <span className="aus-label">Baustellenadresse / Ort</span>
            <input className="aus-input" value={doc.ort} onChange={(e) => aendereDoc((d) => ({ ...d, ort: e.target.value }))} />
          </label>
          <label className="aus-field">
            <span className="aus-label">Bezeichnung (z. B. Teilabnahme EG)</span>
            <input className="aus-input" value={doc.titel} onChange={(e) => aendereDoc((d) => ({ ...d, titel: e.target.value }))} />
          </label>
          <label className="aus-field">
            <span className="aus-label">Sprache des Protokolls</span>
            <select className="aus-select" value={doc.sprache} onChange={(e) => aendereDoc((d) => ({ ...d, sprache: e.target.value === "en" ? "en" : "de" }))}>
              <option value="de">Deutsch</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="aus-field">
            <span className="aus-label">Kunden-E-Mail (optional, für automatischen Versand)</span>
            <input className="aus-input" type="email" multiple inputMode="email" placeholder="mehrere Adressen mit Komma" value={doc.kundeEmail} onChange={(e) => aendereDoc((d) => ({ ...d, kundeEmail: e.target.value }))} />
          </label>
          <div className="aus-field">
            <span className="aus-label">Durchführender Mitarbeiter</span>
            <select
              className="aus-select"
              aria-label="Durchführender Mitarbeiter"
              value={doc.mitarbeiterId ?? ""}
              onChange={(e) => {
                const m = mitarbeiterListe.find((x) => x.id === e.target.value);
                aendereDoc((d) => ({ ...d, mitarbeiterId: m?.id ?? mitarbeiter.id, mitarbeiterName: m?.name ?? mitarbeiter.name }));
              }}
            >
              {!mitarbeiterListe.some((m) => m.id === doc.mitarbeiterId) && <option value={doc.mitarbeiterId ?? ""}>{doc.mitarbeiterName || "–"}</option>}
              {mitarbeiterListe.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
      </section>

      <section className="aus-card">
        <h2 className="aus-h2">2 · Aus Vorlage einfügen (optional)</h2>
        <div className="abn-vorlage-zeile">
          <select className="aus-select" aria-label="Protokoll-Vorlage" value={gewaehlteVorlage} onChange={(e) => setGewaehlteVorlage(e.target.value)}>
            <option value="">{aktiveVorlagen.length ? "Vorlage wählen …" : "Keine Protokoll-Vorlagen vorhanden"}</option>
            {aktiveVorlagen.map((v) => <option key={v.id} value={v.id}>{v.titelDe}</option>)}
          </select>
          <button type="button" className="aus-btn aus-btn-secondary" disabled={!gewaehlteVorlage} onClick={vorlageEinfuegen}>Einfügen</button>
        </div>
        <p className="aus-help">Räume gleichen Namens werden zusammengeführt. Mehrere Vorlagen lassen sich nacheinander einfügen.</p>
        {vorlagenHinweise.length > 0 && (
          <div className="aus-note" role="status"><div className="aus-note-body"><ul>{vorlagenHinweise.map((h) => <li key={h}>{h}</li>)}</ul></div></div>
        )}
        {istAdmin && (
          <div className="abn-vorlage-box">
            <strong>Als Vorlage speichern</strong>
            <div className="abn-vorlage-zeile">
              <input className="aus-input" placeholder="Name der Vorlage" value={vorlagenName} onChange={(e) => setVorlagenName(e.target.value)} />
              <button type="button" className="aus-btn aus-btn-secondary" disabled={vorlageBusy || !vorlagenName.trim() || doc.positionen.length === 0} onClick={alsVorlageSpeichern}>
                Speichern
              </button>
            </div>
            <span className="aus-help">Übernimmt nur Räume, Positionen und Prüfpunkte, keine Kunden-, Kommissions- oder Mengenangaben.</span>
          </div>
        )}
        {vorlageMeldung && <p role="status" className="aus-muted">{vorlageMeldung}</p>}
      </section>

      <StrukturEditor doc={doc} setDoc={aendereDoc} vorlagen={vorlagen} modus="manuell" />

      <section className="aus-card">
        <h2 className="aus-h2">4 · Anlegen</h2>
        {probleme.length > 0 && <ul className="aus-field-error">{probleme.map((p) => <li key={p}>{p}</li>)}</ul>}
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
        <label className="abn-inline">
          <input type="checkbox" checked={offlineSpeichern} onChange={(e) => setOfflineSpeichern(e.target.checked)} />
          Gleich auf diesem Gerät offline speichern (für die Baustelle)
        </label>
        <p className="aus-help">Das Protokoll ist dann auf diesem Gerät ausgecheckt. Für ein anderes Tablet bitte abwählen und dort „Für Baustelle laden“ nutzen.</p>
        <div className="aus-actions">
          <button type="button" className="aus-btn aus-btn-primary aus-btn-lg" disabled={busy || probleme.length > 0} onClick={anlegen}>
            {busy ? "Wird angelegt …" : "Abnahmeprotokoll anlegen"}
          </button>
          <button type="button" className="aus-btn aus-btn-quiet" onClick={() => verwerfen()}>Verwerfen</button>
        </div>
      </section>
    </div>
  );
}

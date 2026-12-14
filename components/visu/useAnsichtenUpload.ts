"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { bereiteDateiAuf, type AufbereiteteAnsicht } from "@/lib/visu/aufbereitung";
import { vergleicheNatuerlich } from "@/lib/visu/bild";
import { BUCKET } from "@/lib/visu/pfade";
import { starteVorgang } from "@/lib/fortschritt";
import { ansichtBestaetigenAction, uploadVorbereitenAction } from "@/app/(app)/visu/actions";

/**
 * Dateien auswählen → im Browser aufbereiten (PDF-Extraktion, Weiß füllen, Vorschau) → direkt in den Speicher laden
 * (Signed Upload URL, nicht durch eine Vercel-Funktion) → Ansicht anlegen. Aufbereitung startet sofort beim Ablegen,
 * damit Namen und Vorschau zu sehen sind, bevor hochgeladen wird.
 */

export type Eintrag = {
  schluessel: string;
  name: string;
  ansicht?: AufbereiteteAnsicht;
  vorschauUrl?: string;
  status: "aufbereiten" | "bereit" | "hochladen" | "fertig" | "fehler";
  fehler?: string;
};

let zaehler = 0;
const PARALLEL_UPLOADS = 2;

export function useAnsichtenUpload() {
  const [eintraege, setEintraege] = useState<Eintrag[]>([]);
  const [laeuft, setLaeuft] = useState(false);
  const urls = useRef<string[]>([]);
  // Aufbereitung nacheinander (Speicher: ein 4K-Bild als RGBA sind schnell 50 MB und mehr).
  const kette = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const aendere = (schluessel: string, patch: Partial<Eintrag>) =>
    setEintraege((alle) => alle.map((e) => (e.schluessel === schluessel ? { ...e, ...patch } : e)));

  const hinzufuegen = useCallback((dateien: File[]) => {
    for (const datei of dateien) {
      const platzhalter = `d${++zaehler}`;
      setEintraege((alle) => [...alle, { schluessel: platzhalter, name: datei.name, status: "aufbereiten" }]);
      kette.current = kette.current.then(async () => {
        try {
          const ansichten = await bereiteDateiAuf(datei, (text) => aendere(platzhalter, { name: text }));
          const neu: Eintrag[] = ansichten.map((a) => {
            const url = URL.createObjectURL(a.vorschau);
            urls.current.push(url);
            return { schluessel: `a${++zaehler}`, name: a.name, ansicht: a, vorschauUrl: url, status: "bereit" };
          });
          setEintraege((alle) => {
            const ohne = alle.filter((e) => e.schluessel !== platzhalter);
            return [...ohne, ...neu].sort((x, y) => (x.status === "aufbereiten" ? 1 : 0) - (y.status === "aufbereiten" ? 1 : 0) || vergleicheNatuerlich(x.name, y.name));
          });
        } catch (e) {
          aendere(platzhalter, { status: "fehler", fehler: e instanceof Error ? e.message : String(e) });
        }
      });
    }
  }, []);

  const entfernen = useCallback((schluessel: string) => setEintraege((alle) => alle.filter((e) => e.schluessel !== schluessel)), []);
  const umbenennen = useCallback((schluessel: string, name: string) => aendere(schluessel, { name }), []);

  /** Alle bereiten Ansichten in das Projekt laden. Gibt die Zahl erfolgreicher Uploads zurück. */
  const hochladen = useCallback(async (projektId: string, liste: Eintrag[]): Promise<{ ok: number; fehler: number }> => {
    await kette.current; // laufende Aufbereitung abwarten
    const offen = liste.filter((e) => (e.status === "bereit" || e.status === "fehler") && e.ansicht);
    if (!offen.length) return { ok: 0, fehler: 0 };
    setLaeuft(true);
    const vorgang = starteVorgang("Ansichten hochladen", { schritt: `0 von ${offen.length}` });
    let ok = 0, fehlgeschlagen = 0, erledigt = 0;
    try {
      const ziele = await uploadVorbereitenAction(projektId, offen.length);
      if (!ziele.ok) throw new Error(ziele.error);
      const speicher = createClient().storage.from(BUCKET);
      const arbeit = offen.map((e, i) => ({ e, ziel: ziele.daten[i] }));
      const einzeln = async ({ e, ziel }: (typeof arbeit)[number]) => {
        const a = e.ansicht!;
        aendere(e.schluessel, { status: "hochladen", fehler: undefined });
        try {
          const [o, v] = await Promise.all([
            speicher.uploadToSignedUrl(ziel.original.pfad, ziel.original.token, a.png, { contentType: "image/png", upsert: true }),
            speicher.uploadToSignedUrl(ziel.vorschau.pfad, ziel.vorschau.token, a.vorschau, { contentType: "image/jpeg", upsert: true }),
          ]);
          if (o.error || v.error) throw new Error((o.error ?? v.error)!.message);
          const r = await ansichtBestaetigenAction(projektId, { ansichtId: ziel.ansichtId, name: e.name.trim() || a.name, quelleDateiname: a.quelleDateiname, breite: a.breite, hoehe: a.hoehe });
          if (!r.ok) throw new Error(r.error);
          aendere(e.schluessel, { status: "fertig" });
          ok++;
        } catch (err) {
          aendere(e.schluessel, { status: "fehler", fehler: err instanceof Error ? err.message : String(err) });
          fehlgeschlagen++;
        } finally {
          erledigt++;
          vorgang.anteil(erledigt, offen.length, `${erledigt} von ${offen.length}`);
        }
      };
      const warteschlange = [...arbeit];
      await Promise.all(Array.from({ length: Math.min(PARALLEL_UPLOADS, warteschlange.length) }, async () => {
        for (let job = warteschlange.shift(); job; job = warteschlange.shift()) await einzeln(job);
      }));
      if (fehlgeschlagen) vorgang.fehler(); else vorgang.fertig();
    } catch (err) {
      vorgang.fehler();
      for (const e of offen) if (e.status !== "fertig") aendere(e.schluessel, { status: "fehler", fehler: err instanceof Error ? err.message : String(err) });
      fehlgeschlagen = offen.length - ok;
    } finally {
      setLaeuft(false);
    }
    return { ok, fehler: fehlgeschlagen };
  }, []);

  const fertigeEntfernen = useCallback(() => setEintraege((alle) => alle.filter((e) => e.status !== "fertig")), []);

  return { eintraege, laeuft, hinzufuegen, entfernen, umbenennen, hochladen, fertigeEntfernen };
}

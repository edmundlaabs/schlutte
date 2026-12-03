"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Zip, ZipPassThrough } from "fflate";
import { formatGroesse } from "@/lib/abnahme/dateien";
import type { KommissionsArchiv } from "@/lib/data/abnahme-dateien";
import { starteVorgang } from "@/lib/fortschritt";

type Paket = { ok: boolean; error?: string; name: string; bytes: number; dateien: { zip: string; size: number; url: string | null }[] };

const wann = (iso: string) => new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });

/** Gesamtpaket als ZIP herunterladen (mit Protokoll) und – danach, bestätigt – die Originalbilder löschen. */
export function ArchivAktionen({ archiv, darfLoeschen }: { archiv: KommissionsArchiv; darfLoeschen: boolean }) {
  const router = useRouter();
  const [stand, setStand] = useState("");
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const ref = archiv.nr ? `nr=${encodeURIComponent(archiv.nr)}` : `id=${encodeURIComponent(archiv.id ?? "")}`;
  const body = { nr: archiv.nr, id: archiv.id };

  async function paket() {
    setBusy(true);
    setFehler("");
    const v = starteVorgang("ZIP-Paket wird erstellt", { schritt: "Dateiliste wird geladen", dauerMs: 8000 });
    try {
      setStand("Dateiliste wird geladen …");
      const res = await fetch(`/api/abnahme/archiv?${ref}`);
      const p = (await res.json()) as Paket;
      if (!res.ok || !p.ok) throw new Error(p.error ?? "Paket konnte nicht vorbereitet werden.");
      const teile: BlobPart[] = [];
      let fertigZip: () => void = () => {};
      const ende = new Promise<void>((ok) => { fertigZip = ok; });
      const zip = new Zip((err, chunk, final) => {
        if (err) throw err;
        teile.push(chunk as BlobPart);
        if (final) fertigZip();
      });
      let n = 0;
      let bytes = 0;
      const gesamt = Math.max(1, p.bytes || p.dateien.reduce((s, d) => s + d.size, 0));
      for (const d of p.dateien) {
        if (!d.url) throw new Error(`Kein Download-Link für ${d.zip}.`);
        setStand(`Datei ${n + 1} von ${p.dateien.length} …`);
        v.melde(3 + (90 * bytes) / gesamt, `Datei ${n + 1} von ${p.dateien.length} · ${formatGroesse(bytes)} von ${formatGroesse(gesamt)}`);
        const r = await fetch(d.url);
        if (!r.ok) throw new Error(`Datei nicht lesbar: ${d.zip} (${r.status})`);
        const daten = new Uint8Array(await r.arrayBuffer());
        // Bilder und PDFs sind schon komprimiert: nur ablegen (ZipPassThrough), das spart Zeit und Speicher.
        const f = new ZipPassThrough(d.zip);
        zip.add(f);
        f.push(daten, true);
        n++;
        bytes += d.size || daten.length;
      }
      v.melde(94, "ZIP wird abgeschlossen");
      zip.end();
      await ende;
      const blob = new Blob(teile, { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${p.name}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      // Erst nach vollständigem Paket protokollieren (wer, wann, wie viele Dateien).
      const log = await fetch("/api/abnahme/archiv", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, dateien: p.dateien.length, bytes: p.bytes }) });
      if (!log.ok) throw new Error(((await log.json().catch(() => ({}))) as { error?: string }).error ?? "Protokoll nicht gespeichert.");
      setStand(`Heruntergeladen: ${p.dateien.length} Dateien, ${formatGroesse(blob.size)}.`);
      v.fertig();
      router.refresh();
    } catch (e) {
      v.fehler();
      setFehler(e instanceof Error ? e.message : "Download fehlgeschlagen.");
      setStand("");
    } finally {
      setBusy(false);
    }
  }

  async function loeschen() {
    const o = archiv.originale;
    if (!window.confirm(`${o.anzahl} Originalbilder (${formatGroesse(o.bytes)}) endgültig löschen?\n\nSie sind im ZIP vom ${archiv.zip ? wann(archiv.zip.created_at) : ""} enthalten. Die Fotos in 1600 px, die PDFs und der Online-Link für den Kunden bleiben erhalten. Das lässt sich nicht rückgängig machen.`)) return;
    setBusy(true);
    setFehler("");
    const v = starteVorgang("Originalbilder werden gelöscht", { dauerMs: 4000 });
    try {
      const r = await fetch("/api/abnahme/archiv/originale", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, bestaetigt: true }) });
      const j = (await r.json()) as { ok: boolean; error?: string };
      if (!r.ok || !j.ok) throw new Error(j.error ?? "Löschen fehlgeschlagen.");
      v.fertig();
      router.refresh();
    } catch (e) {
      v.fehler();
      setFehler(e instanceof Error ? e.message : "Löschen fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="abn-archiv">
      <div className="abn-archiv-knoepfe">
        <button type="button" className="aus-btn aus-btn-secondary" disabled={busy} onClick={paket}>{busy ? "Bitte warten …" : "Gesamtpaket als ZIP"}</button>
        {darfLoeschen && archiv.originale.anzahl > 0 && (
          <button type="button" className="aus-btn aus-btn-quiet abn-archiv-loeschen" disabled={busy || !archiv.kannLoeschen} title={archiv.kannLoeschen ? undefined : archiv.grund} onClick={loeschen}>
            Originalbilder löschen ({archiv.originale.anzahl} · {formatGroesse(archiv.originale.bytes)})
          </button>
        )}
      </div>
      {stand && <p className="abn-muted" role="status">{stand}</p>}
      {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
      <ul className="abn-archiv-log">
        {archiv.zip ? <li>Archiviert (ZIP): {wann(archiv.zip.created_at)} von {archiv.zip.nutzer_name} · {archiv.zip.dateien} Dateien, {formatGroesse(archiv.zip.bytes)}</li> : <li className="abn-muted">Noch nicht als ZIP archiviert.</li>}
        {archiv.geloescht && <li>Originalbilder gelöscht: {wann(archiv.geloescht.created_at)} von {archiv.geloescht.nutzer_name} · {archiv.geloescht.dateien} Dateien, {formatGroesse(archiv.geloescht.bytes)}</li>}
        {!archiv.kannLoeschen && archiv.originale.anzahl > 0 && darfLoeschen && <li className="abn-muted">Originalbilder löschen: {archiv.grund}</li>}
      </ul>
    </div>
  );
}

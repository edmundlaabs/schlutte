"use client";

import { useRouter } from "next/navigation";
import { ladeLokalPdf } from "@/lib/abnahme/pdf/lade";
import { useState } from "react";
import QRCode from "qrcode";
import { bereitePdfNeuAction, linkAktivSetzenAction, neuerLinkAction, pdfNeuErsetztAction } from "@/app/(app)/abnahme/actions";
import { historieTitel, neuePdfPfade } from "@/lib/abnahme/pdf-neu";
import { publicUrl } from "@/lib/abnahme/public-token";
import { createClient } from "@/lib/supabase/client";
import { formatDatum, formatDatumZeit } from "@/lib/abnahme/i18n";
import { alsDatumEingabe, ausDatumEingabe } from "@/lib/abnahme/datum-eingabe";
import { PdfKnopf } from "./PdfKnopf";
import { starteVorgang } from "@/lib/fortschritt";

type Historie = { id: string; grund: string; ersetzt_at: string; von: string | null; art?: string | null };

/**
 * Bereich „Online-Link und PDF“ auf der Protokollseite: Link anzeigen/kopieren/öffnen, QR, Status. CEO/Admin: deaktivieren,
 * neuen Link erzeugen, PDF neu erzeugen (interne und Mail-Fassung, im Browser mit dem aktuellen Generator; seit 1.12.0
 * ersetzt das den früheren Knopf „PDF mit Foto-Link neu erzeugen“). Ältere Fassungen bleiben abrufbar.
 * 1.27.1: Datumsfeld neben dem Knopf – das gewählte Datum kommt aufs PDF und wird Abschlussdatum (Listen, Online-Link,
 * Dateiname), die Uhrzeit bleibt. 1.27.2: gilt auch für das Datum unter den Unterschriften.
 */
export function OnlineLink({
  id, token, aktiv, erstelltAt, widerrufenAt, istAdmin, abgeschlossen, hatPdf, historie, datum,
}: {
  id: string;
  /** Abschlussdatum des Protokolls (ISO); Vorbelegung des Datumsfelds. */
  datum: string | null;
  token: string | null;
  aktiv: boolean;
  erstelltAt: string | null;
  widerrufenAt: string | null;
  istAdmin: boolean;
  abgeschlossen: boolean;
  hatPdf: boolean;
  historie: Historie[];
}) {
  const router = useRouter();
  const [qr, setQr] = useState<string | null>(null);
  const [zeigeQr, setZeigeQr] = useState(false);
  const [busy, setBusy] = useState("");
  const [fehler, setFehler] = useState("");
  const [info, setInfo] = useState("");
  const [pdfEmpfohlen, setPdfEmpfohlen] = useState(false);
  const [pdfDatum, setPdfDatum] = useState(alsDatumEingabe(datum));
  const heute = alsDatumEingabe(new Date());
  const url = token ? publicUrl(token) : null;

  async function zeigeQrCode() {
    if (!url) return;
    if (!qr) setQr(await QRCode.toDataURL(url, { margin: 2, width: 320, errorCorrectionLevel: "M" }));
    setZeigeQr((v) => !v);
  }
  async function kopieren() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setInfo("Link kopiert.");
    } catch {
      setInfo("Kopieren nicht möglich – bitte den Link markieren und kopieren.");
    }
  }
  async function aktivSetzen(neu: boolean) {
    if (!neu && !confirm("Link deaktivieren? Kunden sehen dann „Link ungültig oder deaktiviert“, auch über den QR-Code im PDF.")) return;
    setBusy("aktiv"); setFehler(""); setInfo("");
    const r = await linkAktivSetzenAction(id, neu);
    setBusy("");
    if (!r.ok) setFehler(r.error);
    else router.refresh();
  }
  async function neuerLink() {
    if (!confirm("Neuen Link erzeugen? Der bisherige Link und der QR-Code im bereits versendeten PDF werden ungültig.")) return;
    setBusy("neu"); setFehler(""); setInfo("");
    const r = await neuerLinkAction(id);
    setBusy("");
    if (!r.ok) { setFehler(r.error); return; }
    setQr(null); setZeigeQr(false); setPdfEmpfohlen(true);
    setInfo("Neuer Link erzeugt. Das PDF enthält noch den alten QR-Code – bitte jetzt „PDF neu erzeugen“.");
    router.refresh();
  }
  async function pdfNeu() {
    const neuesDatum = pdfDatum && pdfDatum !== alsDatumEingabe(datum) ? ausDatumEingabe(pdfDatum, datum) : null;
    if (pdfDatum && pdfDatum !== alsDatumEingabe(datum) && !neuesDatum) { setFehler("Bitte ein gültiges Datum wählen."); return; }
    const ohneLink = !token ? "\n\nDieses Protokoll hat noch keinen Online-Link – er wird dabei angelegt und der QR-Code ins PDF übernommen." : "";
    const datumText = neuesDatum
      ? `\n\nDatum auf dem PDF: ${formatDatum(neuesDatum, "de")} (bisher ${formatDatum(datum, "de") || "—"}). Es ist danach das einzige Datum auf dem PDF (auch bei den Unterschriften) und gilt für Listen, Online-Link und Dateiname.`
      : "";
    if (!confirm(`PDF neu erzeugen?\n\nInterne Fassung und Mail-Fassung werden aus dem gespeicherten Protokoll mit dem aktuellen Layout neu erstellt, mit QR-Code zum Online-Link. Inhalt und Unterschriften bleiben unverändert. Die bisherigen PDFs bleiben unter „Ältere Fassungen“ erhalten. Es wird nichts versendet.${datumText}${ohneLink}`)) return;
    setBusy("pdf"); setFehler(""); setInfo("");
    const f = starteVorgang("PDF wird neu erzeugt", { schritt: "Protokoll wird vom Server geholt", dauerMs: 8000 });
    try {
      const v = await bereitePdfNeuAction(id);
      if (!v.ok) throw new Error(v.error);
      f.melde(5, "PDF-Generator wird geladen");
      const { erzeugeBeidePdfAusServer } = await ladeLokalPdf();
      const doc = neuesDatum ? { ...v.data.doc, abgeschlossenAt: neuesDatum } : v.data.doc;
      const pdf = await erzeugeBeidePdfAusServer(doc, v.data.signed, f.bereich(8, 85));
      const pfade = neuePdfPfade(id);
      const sb = createClient();
      const lade = async (pfad: string, bytes: Uint8Array) => {
        const up = await sb.storage.from("abnahme").upload(pfad, new Blob([bytes as BlobPart], { type: "application/pdf" }), { contentType: "application/pdf", upsert: false });
        if (up.error) throw new Error(`Upload: ${up.error.message}`);
      };
      f.melde(86, "Interne Fassung wird hochgeladen");
      await lade(pfade.intern, pdf.intern);
      f.melde(92, "Mail-Fassung wird hochgeladen");
      if (pdf.mail) await lade(pfade.mail, pdf.mail);
      f.melde(97, "Wird gespeichert");
      const fin = await pdfNeuErsetztAction(id, { intern: pfade.intern, mail: pdf.mail ? pfade.mail : null }, undefined, neuesDatum);
      if (!fin.ok) throw new Error(fin.error);
      f.fertig();
      setPdfEmpfohlen(false);
      setInfo(fin.data.mailErsetzt
        ? "Interne Fassung und Mail-Fassung neu gespeichert. Die bisherigen stehen unter „Ältere Fassungen“."
        : "Interne Fassung neu gespeichert (die bisherige steht unter „Ältere Fassungen“). Die Mail-Fassung blieb unverändert.");
      router.refresh();
    } catch (e) {
      f.fehler();
      setFehler(e instanceof Error ? e.message : "PDF konnte nicht erzeugt werden.");
    } finally {
      setBusy("");
    }
  }

  if (!abgeschlossen) return null;
  return (
    <div className="aus-card" id="online-link">
      <h2 className="aus-h2">Online-Link und PDF</h2>
      {!url ? (
        <p className="aus-muted">Für dieses Protokoll gibt es noch keinen Online-Link (es wurde vor Version 1.7 abgeschlossen).</p>
      ) : (
        <>
          <p>
            <span className={aktiv ? "abn-chip is-ok" : "abn-chip is-bad"}>{aktiv ? "aktiv" : "deaktiviert"}</span>
            <span className="aus-muted"> · erstellt {formatDatumZeit(erstelltAt, "de") || "—"}{!aktiv && widerrufenAt ? ` · deaktiviert ${formatDatumZeit(widerrufenAt, "de")}` : ""}</span>
          </p>
          <p><a href={url} target="_blank" rel="noreferrer noopener" style={{ overflowWrap: "anywhere" }}>{url}</a></p>
          <div className="aus-actions">
            <button type="button" className="aus-btn aus-btn-secondary" onClick={kopieren}>Link kopieren</button>
            <a className="aus-btn aus-btn-secondary" href={url} target="_blank" rel="noreferrer noopener">Öffnen</a>
            <button type="button" className="aus-btn aus-btn-secondary" onClick={zeigeQrCode}>{zeigeQr ? "QR ausblenden" : "QR anzeigen"}</button>
          </div>
          {zeigeQr && qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR-Code zum Online-Link" width={200} height={200} style={{ marginTop: 12, background: "#fff" }} />
          )}
        </>
      )}

      {istAdmin && (
        <div className="aus-actions" style={{ marginTop: 16 }}>
          {url && (
            <button type="button" className="aus-btn aus-btn-quiet" disabled={busy !== ""} onClick={() => aktivSetzen(!aktiv)}>
              {busy === "aktiv" ? "…" : aktiv ? "Link deaktivieren" : "Link wieder aktivieren"}
            </button>
          )}
          {url && (
            <button type="button" className="aus-btn aus-btn-quiet" disabled={busy !== ""} onClick={neuerLink}>{busy === "neu" ? "…" : "Neuen Link erzeugen"}</button>
          )}
          <label className="abn-pdf-datum">
            <span className="aus-label">Datum auf dem PDF</span>
            <input className="aus-input" type="date" max={heute} disabled={busy !== ""} value={pdfDatum}
              onChange={(e) => { setPdfDatum(e.target.value); setFehler(""); }} />
          </label>
          <button type="button" className={pdfEmpfohlen ? "aus-btn aus-btn-primary" : "aus-btn aus-btn-secondary"} disabled={busy !== ""} onClick={pdfNeu}>
            {busy === "pdf" ? "PDF wird erzeugt …" : hatPdf ? "PDF neu erzeugen" : "PDF erzeugen"}
          </button>
        </div>
      )}
      {info && <p className="aus-help" role="status">{info}</p>}
      {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}

      {historie.length > 0 && (
        <>
          <h3 className="aus-h3" style={{ marginTop: 20 }}>Ältere Fassungen</h3>
          <ul className="aus-list">
            {historie.map((h) => (
              <li key={h.id} className="aus-item">
                <div className="aus-item-main">
                  <PdfKnopf href={`/api/abnahme/pdf?typ=abnahme&id=${id}&art=historie&hid=${h.id}`}>{historieTitel(h.art)} bis {formatDatumZeit(h.ersetzt_at, "de")} ansehen / herunterladen</PdfKnopf>
                  <div className="aus-item-meta">ersetzt: {h.grund}{h.von ? ` · ${h.von}` : ""}</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

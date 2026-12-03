import Link from "next/link";
import { listAblage } from "@/lib/data/abnahme";
import { ladeKommissionsDateien, type KommissionsDateien } from "@/lib/data/abnahme-dateien";
import { DateienUebersicht } from "@/components/abnahme/DateienUebersicht";
import { formatDatum } from "@/lib/abnahme/i18n";
import { kommissionAnzeige } from "@/lib/abnahme/kommission";
import { requireAppAccess } from "@/lib/auth/app-access";
import { AblageLoeschen } from "@/components/abnahme/AblageLoeschen";
import { AblageStand } from "@/components/abnahme/AblageStand";
import { PdfKnopf } from "@/components/abnahme/PdfKnopf";
import { REGIE_AKTIV } from "@/lib/abnahme/regie-aktiv";

export const metadata = { title: "Ablage" };

type SP = { q?: string; typ?: string; status?: string; mitarbeiter?: string; von?: string; bis?: string; kommission?: string };

const statusText = (s: string) =>
  s === "abgeschlossen" ? "abgeschlossen" : s === "in_arbeit" ? "in Arbeit" : s === "entwurf" ? "Entwurf" : "bereit";

export default async function AblagePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireAppAccess("abnahme");
  let eintraege: Awaited<ReturnType<typeof listAblage>> = [];
  let fehler = "";
  let dateien: KommissionsDateien[] = [];
  try {
    eintraege = await listAblage(sp);
    dateien = await ladeKommissionsDateien(eintraege).catch((e) => {
      console.error("Dateiübersicht:", e);
      return [];
    });
  } catch (e) {
    fehler = e instanceof Error ? e.message : "Ablage nicht verfügbar.";
  }
  const hatFilter = Object.values(sp).some(Boolean);
  const heute = new Date();
  const inArbeit = eintraege.filter((e) => e.status !== "abgeschlossen").length;
  const offenGesamt = eintraege.reduce((n, e) => n + e.offeneMaengel, 0);

  return (
    <>
      <AblageStand ids={eintraege.map((e) => e.id)} />
      <header className="abn-doc-head">
        <div>
          <h1 className="abn-doc-h1">Ablage</h1>
          <p className="abn-doc-lede">{REGIE_AKTIV ? "Abnahmeprotokolle und Regieberichte." : "Abnahmeprotokolle."} Mit offenen Mängeln markierte Protokolle brauchen einen Nachtrag.</p>
        </div>
        <dl className="abn-meta">
          <div>
            <dt>{heute.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}</dt>
            <dd>{heute.getFullYear()}</dd>
          </div>
          <div>
            <dt>Dokumente</dt>
            <dd>{inArbeit} in Arbeit{offenGesamt > 0 && <> · <span className="abn-rot">{offenGesamt} offen</span></>}</dd>
          </div>
        </dl>
      </header>

      <div className="abn-aktionen">
        <Link className="aus-btn aus-btn-primary" href="/abnahme/neu">Neues Protokoll</Link>
      </div>

      <form className="abn-filter" method="get">
        <input className="aus-input abn-filter-q" name="q" placeholder="Kommission oder Kunde" defaultValue={sp.q ?? ""} aria-label="Kommission oder Kunde" />
        <select className="aus-select" name="typ" defaultValue={sp.typ ?? ""} aria-label="Typ">
          <option value="">Alle Typen</option>
          <option value="abnahme">Abnahmeprotokoll</option>
          {(REGIE_AKTIV || sp.typ === "regie") && <option value="regie">Regiebericht</option>}
        </select>
        <select className="aus-select" name="kommission" defaultValue={sp.kommission ?? ""} aria-label="Kommission">
          <option value="">Mit und ohne Kommission</option>
          <option value="ohne">Nur ohne Kommission</option>
        </select>
        <select className="aus-select" name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Alle Status</option>
          <option value="bereit">bereit</option>
          <option value="in_arbeit">in Arbeit</option>
          <option value="abgeschlossen">abgeschlossen</option>
        </select>
        <input className="aus-input" name="mitarbeiter" placeholder="Mitarbeiter" defaultValue={sp.mitarbeiter ?? ""} aria-label="Mitarbeiter" />
        <input className="aus-input" type="date" name="von" defaultValue={sp.von ?? ""} aria-label="Von" />
        <input className="aus-input" type="date" name="bis" defaultValue={sp.bis ?? ""} aria-label="Bis" />
        <div className="abn-filter-btns">
          <button className="aus-btn aus-btn-secondary" type="submit">Filtern</button>
          {hatFilter && <Link className="aus-btn aus-btn-quiet" href="/abnahme">Zurücksetzen</Link>}
        </div>
      </form>

      {fehler && (
        <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>{fehler} Wurde die Migration <code>20261120_abnahme.sql</code> ausgeführt?</p></div></div>
      )}
      {!fehler && eintraege.length === 0 && <p className="aus-muted">Keine Dokumente gefunden.</p>}

      <ol className="abn-eintraege">
        {eintraege.map((e) => {
          const href = e.typ === "abnahme" ? `/abnahme/protokoll/${e.id}` : `/abnahme/regie/ansicht/${e.id}`;
          const art = e.typ === "abnahme" ? (e.abnahme_art === "teilabnahme" ? "Teilabnahme" : "Abnahmeprotokoll") : "Regiebericht";
          const nr = (e.kommission_nr ?? "").trim();
          return (
            <li key={`${e.typ}-${e.id}`} className="abn-eintrag">
              <div className="abn-eintrag-kopf">
                <Link className="abn-eintrag-titel" href={href}>
                  {nr ? <span className="abn-nr">{nr}</span> : kommissionAnzeige(nr, "de")}
                  {e.kunde && <> • {e.kunde}</>} • {art}
                </Link>
                <div className="abn-eintrag-chips">
                  <Link className={`abn-chip abn-chip-knopf${e.status === "abgeschlossen" ? " is-ok" : ""}`} href={href} title={e.typ === "abnahme" ? "Abnahmeprotokoll öffnen" : "Regiebericht öffnen"}>{statusText(e.status)}</Link>
                  {e.abnahme_art === "teilabnahme" && <span className="abn-chip abn-chip-teil" title="Teilabnahme: offene Punkte in der Mängelliste">Teilabnahme</span>}
                  {e.offeneMaengel > 0 && (
                    <Link
                      className="abn-chip abn-chip-knopf is-bad"
                      href={e.typ === "abnahme" && e.status === "abgeschlossen" ? `/abnahme/protokoll/${e.id}/behebung` : href}
                      title="Mängelliste öffnen"
                    >{e.offeneMaengel} offene{e.offeneMaengel === 1 ? "r Mangel" : " Mängel"}</Link>
                  )}
                </div>
              </div>
              <div className="abn-eintrag-body">
                <div>
                  <div className="abn-eintrag-kunde">
                    {e.typ === "regie" ? "Regiebericht" : `${e.abnahme_art === "teilabnahme" ? "Teilabnahme" : "Abnahme"} Nr. ${e.version}`}
                  </div>
                  {(e.projekt || e.titel || e.ort) && (
                    <div>{[(e.projekt || e.titel || "").trim(), (e.ort ?? "").trim()].filter(Boolean).join(" • ")}</div>
                  )}
                  <div className="abn-muted">
                    {e.status === "abgeschlossen" ? "Abgeschlossen" : "Erstellt"} {formatDatum(e.datum, "de")}
                    {e.mitarbeiter_name && <> • {e.mitarbeiter_name}</>}
                  </div>
                </div>
                <div className="abn-eintrag-links">
                  <Link href={href}>Öffnen</Link>
                  {e.pdf_path && <PdfKnopf href={`/api/abnahme/pdf?typ=${e.typ}&id=${e.id}`}>PDF</PdfKnopf>}
                  {(e.status !== "abgeschlossen" || ctx.isFinance) && (
                    <AblageLoeschen
                      typ={e.typ}
                      id={e.id}
                      abgeschlossen={e.status === "abgeschlossen"}
                      bezeichnung={`${e.typ === "regie" ? "Regiebericht" : "Abnahmeprotokoll"} ${kommissionAnzeige(e.kommission_nr, "de")} · ${e.kunde}`}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {eintraege.length > 0 && <DateienUebersicht daten={dateien} darfLoeschen={ctx.isFinance} />}

      {eintraege.length > 0 && (
        <div className="abn-summe">
          <span>Gesamt {eintraege.length} {eintraege.length === 1 ? "Dokument" : "Dokumente"}</span>
          <span>{offenGesamt > 0 ? <span className="abn-rot">{offenGesamt} offene Mängel</span> : "keine offenen Mängel"}</span>
        </div>
      )}
    </>
  );
}

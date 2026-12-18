import Link from "next/link";
import { abnahmeArtVon, empfaengerListe, protokollTitel, teilnehmerText } from "@/lib/abnahme/abschluss-daten";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { notFound } from "next/navigation";
import { ladeProtokollDoc, listPdfHistorie, listStaende, listVersand, listVersionen } from "@/lib/data/abnahme";
import { OnlineLink } from "@/components/abnahme/OnlineLink";
import { requireAppAccess } from "@/lib/auth/app-access";
import { formatDatum, formatDatumZeit } from "@/lib/abnahme/i18n";
import { fortschritt, relevantePositionen } from "@/lib/abnahme/logic";
import { DetailAktionen } from "@/components/abnahme/DetailAktionen";
import { KommissionZuordnen } from "@/components/abnahme/KommissionZuordnen";
import { BearbeitenButton } from "@/components/abnahme/BearbeitenButton";
import { KopfBearbeiten } from "@/components/abnahme/KopfBearbeiten";
import { ProtokollZuweisen } from "@/components/abnahme/ProtokollZuweisen";
import { ladeZuweisungAnzeige, zielVon } from "@/lib/data/abnahme-zuweisung";
import { datumBerlin, mailStatusText } from "@/lib/abnahme/zuweisung";
import { getActiveEmployees } from "@/lib/data/employees";
import { hatKommission, kommissionAnzeige } from "@/lib/abnahme/kommission";
import { dokumenteFuerDateien, ladeKommissionsDateien } from "@/lib/data/abnahme-dateien";
import { DateienUebersicht } from "@/components/abnahme/DateienUebersicht";
import { PdfKnopf } from "@/components/abnahme/PdfKnopf";
import { GerdaUebertragen } from "@/components/abnahme/GerdaUebertragen";
import { ladeGerdaVorschau } from "@/lib/data/abnahme-gerda";
import { appAccessOf } from "@/lib/auth/app-access";

export const metadata = { title: "Protokoll" };

export default async function ProtokollDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAppAccess("abnahme");
  const { id } = await params;
  const doc = await ladeProtokollDoc(id);
  if (!doc) notFound();
  const [versand, versionen, staende, pdfHistorie, dateien, zuweisung] = await Promise.all([
    listVersand("abnahme", id), listVersionen(id), listStaende(id), listPdfHistorie(id),
    dokumenteFuerDateien(doc.kommissionNr.trim() || null, id).then(ladeKommissionsDateien).catch((e) => {
      console.error("Dateiübersicht:", e);
      return [];
    }),
    // 1.17.0: letzte Zuweisung und Benachrichtigung (null vor der Migration oder ohne Zuweisung).
    ladeZuweisungAnzeige(id).catch(() => null),
  ]);
  // 1.27.0: „In Gerda übertragen“ (nur abgeschlossene Protokolle; Fehler blendet nur den Knopf aus).
  const gerda = doc.status === "abgeschlossen" ? await ladeGerdaVorschau(doc).catch((e) => {
    console.error("Gerda-Vorschau:", e);
    return null;
  }) : null;
  const f = fortschritt(relevantePositionen(doc));
  const offene = doc.maengel.filter((m) => !m.erledigtAt);
  const istAdmin = ctx.isFinance;
  const mitarbeiterAlle = (await getActiveEmployees().catch(() => [])).filter((e) => e.id && e.is_active !== false);
  const zuweisungsZiele = mitarbeiterAlle.map(zielVon);
  const zuweisungStatus = zuweisung ? mailStatusText(zuweisung) : null;
  // 1.12.0: Vorschlag für „erneut senden“ = dieselben Empfänger wie beim Abschluss (Teilnehmer, Mitarbeiter, Kopie, Altfeld).
  const empfaenger = empfaengerListe(doc, mitarbeiterAlle.map((e) => ({ id: e.id as string, name: e.name, email: e.email && !isSyntheticLoginEmail(e.email) ? e.email : null })));
  const art = abnahmeArtVon(doc);

  return (
    <>
      <header className="aus-head">
        <Link className="aus-back" href="/abnahme">← Ablage</Link>
        <span className="aus-eyebrow">{protokollTitel(art, "de")}{doc.version > 1 ? ` · Version ${doc.version}` : ""}</span>
        <h1 className="aus-h1">{kommissionAnzeige(doc.kommissionNr, "de")} · {doc.kunde}</h1>
        {doc.titel && <p className="aus-lede">{doc.titel}</p>}
      </header>

      <div className="aus-card">
        <dl className="aus-kv">
          <dt>Status</dt><dd>{doc.status === "abgeschlossen" ? "abgeschlossen" : doc.status === "in_arbeit" ? "in Arbeit" : "bereit"}</dd>
          {doc.projekt && (<><dt>Projekt</dt><dd>{doc.projekt}</dd></>)}
          {doc.ort && (<><dt>Ort</dt><dd>{doc.ort}</dd></>)}
          <dt>Herkunft</dt><dd>{doc.quelle === "manuell" ? "manuell angelegt" : doc.quelle === "vorlage" ? "aus Protokoll-Vorlage" : "Profacto-Import"}</dd>
          <dt>Mitarbeiter</dt>
          <dd>
            {doc.mitarbeiterName || "—"}
            {zuweisung?.am && (
              <span className="abn-zuweisung-info">
                zugewiesen{zuweisung.vonName ? ` von ${zuweisung.vonName}` : ""} am {datumBerlin(zuweisung.am)}
                {zuweisungStatus && <> · <span className={zuweisung.mailStatus === "fehler" ? "abn-zuweisung-fehler" : undefined}>{zuweisungStatus}</span></>}
              </span>
            )}
            {doc.status !== "abgeschlossen" && (
              <ProtokollZuweisen id={id} aktuellId={doc.mitarbeiterId} aktuellName={doc.mitarbeiterName} ichId={ctx.employee?.id ?? null} mitarbeiter={zuweisungsZiele} />
            )}
          </dd>
          {(doc.weitereMitarbeiter ?? []).length > 0 && (<><dt>Weitere Mitarbeiter</dt><dd>{doc.weitereMitarbeiter!.map((m) => m.name).join(", ")}</dd></>)}
          {doc.teilnehmer.length > 0 && (<><dt>Teilnehmer</dt><dd>{teilnehmerText(doc.teilnehmer)}</dd></>)}
          <dt>Art</dt><dd>{art === "teilabnahme" ? "Teilabnahme" : "Abnahme"}{doc.status !== "abgeschlossen" && <span className="aus-muted"> (wird beim Abschluss festgelegt)</span>}</dd>
          {doc.status === "abgeschlossen" && (<><dt>Übergeben</dt><dd>{[doc.pflegeanleitung ? "Pflegeanleitung" : "", doc.grabnerordner ? "Grabnerordner" : ""].filter(Boolean).join(", ") || "—"}</dd></>)}
          <dt>Datum</dt><dd>{formatDatumZeit(doc.abgeschlossenAt ?? doc.beginnAt, "de") || "—"}</dd>
          <dt>Sprache</dt><dd>{doc.sprache === "en" ? "English" : "Deutsch"}</dd>
          <dt>Positionen</dt><dd>{f.gesamt} · i. O. {f.io} · Mangel {f.mangel} · fehlt {f.fehlt} · nicht prüfbar {f.nichtPruefbar} · offen {f.offen}</dd>
        </dl>
        <div className="aus-actions">
          {doc.pdfPath && (
            <>
              <PdfKnopf className="aus-btn aus-btn-primary" href={`/api/abnahme/pdf?typ=abnahme&id=${id}`}>PDF ansehen / herunterladen</PdfKnopf>
            </>
          )}
          {doc.originalPath && <PdfKnopf className="aus-btn aus-btn-quiet" href={`/api/abnahme/pdf?typ=abnahme&id=${id}&art=original`}>Original-Positionsliste</PdfKnopf>}
          {doc.status !== "abgeschlossen" && <BearbeitenButton typ="abnahme" id={id} label="Begehung starten / anpassen" />}
          {doc.status !== "abgeschlossen" && (
            <KopfBearbeiten
              typ="abnahme"
              id={id}
              werte={{ kunde: doc.kunde, projekt: doc.projekt, titel: doc.titel, ort: doc.ort, sprache: doc.sprache, kundeEmail: doc.kundeEmail, kopieEmail: doc.kopieEmail, bemerkung: doc.bemerkung }}
            />
          )}
        </div>
      </div>

      <OnlineLink
        id={id}
        token={doc.publicToken ?? null}
        datum={doc.abgeschlossenAt ?? null}
        aktiv={doc.publicAktiv !== false}
        erstelltAt={doc.publicErstelltAt ?? null}
        widerrufenAt={doc.publicWiderrufenAt ?? null}
        istAdmin={istAdmin}
        abgeschlossen={doc.status === "abgeschlossen"}
        hatPdf={Boolean(doc.pdfPath)}
        historie={pdfHistorie}
      />

      {doc.status === "abgeschlossen" && (
        <div className="aus-card">
          <h2 className="aus-h2">Mängelliste nach Abschluss</h2>
          <p className="aus-muted">Alle Punkte im Status Mangel, fehlt und nicht prüfbar: zuordnen (intern / extern), abhaken, 2. Abnahme anlegen.</p>
          <div className="aus-actions">
            <Link className="aus-btn aus-btn-primary" href={`/abnahme/protokoll/${id}/behebung`}>Mängelliste öffnen</Link>
            <Link className="aus-btn aus-btn-secondary" href={`/abnahme/protokoll/${id}/nachtraege`}>Nachträge öffnen{(doc.kundenwuensche?.length ?? 0) > 0 ? ` (${doc.kundenwuensche!.length})` : ""}</Link>
          </div>
          {gerda && !gerda.nichtBereit && <GerdaUebertragen protokollId={id} start={gerda} gerdaZugriff={appAccessOf(ctx).includes("gerda")} />}
        </div>
      )}
      {doc.folgeVon && (
        <div className="aus-card"><p>2. Abnahme zu <Link href={`/abnahme/protokoll/${doc.folgeVon}`}>diesem Protokoll</Link>. <Link href={`/abnahme/protokoll/${doc.folgeVon}/nachtraege`}>Nachträge der vorherigen Abnahme öffnen</Link></p></div>
      )}

      {!hatKommission(doc) && doc.status !== "abgeschlossen" && (
        <KommissionZuordnen id={id} />
      )}

      <DateienUebersicht daten={dateien} darfLoeschen={ctx.isFinance} />

      {staende.length > 0 && (
        <section className="aus-card">
          <h2 className="aus-h2">Frühere Stände (Abgleich)</h2>
          <p className="aus-muted">Vor jedem Abgleich zweier Stände werden beide archiviert. Zum Nachsehen als JSON herunterladbar.</p>
          <ul className="aus-list">
            {staende.map((s) => (
              <li key={s.id} className="aus-item">
                <div className="aus-item-main">
                  <strong>{s.art === "tablet" ? "Stand des Tablets" : "Stand des Servers"}</strong> · Version {s.rev}
                  <div className="aus-item-meta">{formatDatumZeit(s.created_at, "de")}{s.von ? ` · ${s.von}` : ""}</div>
                </div>
                <div className="aus-item-side"><a href={`/api/abnahme/stand?id=${s.id}`}>JSON</a></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DetailAktionen
        id={id}
        abgeschlossen={doc.status === "abgeschlossen"}
        hatPdf={Boolean(doc.pdfPath)}
        kundeEmail={empfaenger.adressen.join(", ")}
        kopieEmail={doc.kopieEmail}
        istAdmin={istAdmin}
        nachtraege={versionen.filter((v) => v.version > doc.version).length}
        versand={versand}
        offeneMaengel={offene.map((m) => {
          const pos = doc.positionen.find((p) => p.id === m.positionId);
          const raum = doc.raeume.find((r) => r.id === m.raumId);
          return { id: m.id, text: m.text, frist: m.frist ? formatDatum(m.frist, "de") : "", wo: `${raum?.name ?? ""}${pos ? ` · ${pos.nr} ${pos.titel}` : ""}` };
        })}
      />

      {versionen.length > 1 && (
        <div className="aus-card">
          <h2 className="aus-h2">Versionen</h2>
          <ul className="aus-list">
            {versionen.map((v) => (
              <li key={v.id} className="aus-item">
                <Link href={`/abnahme/protokoll/${v.id}`}>Version {v.version}{v.id === id ? " (diese)" : ""}</Link>
                <span className="aus-muted"> · {v.status === "abgeschlossen" ? `abgeschlossen ${formatDatum(v.abgeschlossen_at, "de")}` : v.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Normalfall: Versandprotokoll steht in „An Kunden senden“ neben dem Knopf. Hier nur, wenn diese Karte fehlt. */}
      {!(doc.status === "abgeschlossen" && doc.pdfPath) && versand.length > 0 && <div className="aus-card">
        <h2 className="aus-h2">Versandprotokoll</h2>
        {versand.length === 0 ? <p className="aus-muted">Noch nicht versendet.</p> : (
          <ul className="aus-list">
            {versand.map((v) => (
              <li key={v.id} className="aus-item">
                <div className="aus-item-main">
                  <strong>{v.an}</strong>{v.kopie && <span className="aus-muted"> (Kopie: {v.kopie})</span>}
                  <div className="aus-item-meta">{formatDatumZeit(v.ausgeloest_at, "de")}{v.ausgeloest_von_name && <> · {v.ausgeloest_von_name}</>}</div>
                </div>
                <div className="aus-item-side">
                  <span className={v.status === "gesendet" ? "abn-chip is-ok" : v.status === "fehler" ? "abn-chip is-bad" : "abn-chip"}>{v.status}</span>
                  {v.fehler && <span className={v.status === "gesendet" ? "abn-chip" : "aus-field-error"}>{v.fehler}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </>
  );
}

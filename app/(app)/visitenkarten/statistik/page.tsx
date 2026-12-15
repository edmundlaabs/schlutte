import Link from "next/link";
import { ladeAlleInhaber, ladeStatistik } from "@/lib/data/visitenkarten";
import { BRAND_KEYS, BRANDS, isBrandKey } from "@/lib/visitenkarten/brands";
import { buendle, werteAus, type KartenInfo, type Summen } from "@/lib/visitenkarten/statistik";
import { WALLET_AKTIV } from "@/lib/visitenkarten/wallet";
import { NFC_AKTIV } from "@/lib/visitenkarten/url";
import { VerlaufDiagramm } from "@/components/visitenkarten/VerlaufDiagramm";

export const dynamic = "force-dynamic";

const ZEITRAEUME = [
  { tage: 7, label: "7 Tage" },
  { tage: 30, label: "30 Tage" },
  { tage: 90, label: "90 Tage" },
  { tage: 365, label: "12 Monate" },
];

// Farbe folgt der Quelle, nicht dem Rang (NFC zurückgestellt → ausgeblendet, Farben bleiben fest).
const ALLE_QUELLEN = [
  { key: "qr", label: "QR-Code", farbe: "var(--vka-serie-1)" },
  { key: "nfc", label: "NFC-Karte", farbe: "var(--vka-serie-2)" },
  { key: "link", label: "Link", farbe: "var(--vka-serie-3)" },
] as const;
const QUELLEN = ALLE_QUELLEN.filter((q) => NFC_AKTIV || q.key !== "nfc");

function heuteBerlin(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}
function minusTage(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}
function datum(iso: string): string {
  const [j, m, t] = iso.split("-");
  return `${t}.${m}.${j}`;
}
const zahl = (n: number) => new Intl.NumberFormat("de-DE").format(n);
const prozent = (teil: number, ganz: number) => (ganz ? `${Math.round((teil / ganz) * 100)} %` : "–");

function Quellen({ s }: { s: Summen }) {
  return (
    <>
      <td className="vka-zahl">{zahl(s.quelle.qr)}</td>
      {NFC_AKTIV && <td className="vka-zahl">{zahl(s.quelle.nfc)}</td>}
      <td className="vka-zahl">{zahl(s.quelle.link)}</td>
    </>
  );
}

/** G – Statistik: nur zusammengefasste Zahlen, keine Besucherdaten. */
export default async function StatistikSeite({
  searchParams,
}: {
  searchParams: Promise<{ zeitraum?: string; brand?: string; art?: string }>;
}) {
  const s = await searchParams;
  const zeitraum = ZEITRAEUME.find((z) => String(z.tage) === s.zeitraum)?.tage ?? 30;
  const bis = heuteBerlin();
  const von = minusTage(bis, zeitraum - 1);
  const brand = isBrandKey(s.brand) ? s.brand : null;
  const art = s.art === "extern" || s.art === "mitarbeiter" ? s.art : null;

  const [inhaber, zeilen] = await Promise.all([ladeAlleInhaber(), ladeStatistik(von, bis)]);
  const karten: KartenInfo[] = inhaber.flatMap((i) =>
    i.karten.map((k) => ({ id: k.id, brand: k.brand, inhaberId: i.id, inhaber: `${i.vorname} ${i.nachname}`, extern: i.extern, slug: k.slug, aktiv: k.aktiv }))
  );
  const a = werteAus(zeilen, karten, von, bis, { brand, art });
  const g = a.gesamt;
  const woche = zeitraum > 60;
  const verlauf = buendle(a.verlauf, woche ? 7 : 1);
  const aktiveKarten = a.jeKarte.filter((k) => k.aktiv).length;

  return (
    <div className="m-page vka-seite vka-viz">
      <Link href="/visitenkarten" className="vka-zurueck">
        ← Visitenkarten
      </Link>
      <div className="m-hero vka-kopf" style={{ marginTop: 14 }}>
        <div>
          <span className="grb-eyebrow">Visitenkarten</span>
          <h1 className="grb-h-h1 vka-titel">Statistik</h1>
          <p className="vka-lede">
            {datum(von)} – {datum(bis)} · nur zusammengefasste Zahlen, keine Daten über Besucher
          </p>
        </div>
      </div>

      <form className="vka-filter" method="get">
        <label className="vka-feld">
          <span>Zeitraum</span>
          <select className="grb-input" name="zeitraum" defaultValue={String(zeitraum)}>
            {ZEITRAEUME.map((z) => (
              <option key={z.tage} value={z.tage}>
                {z.label}
              </option>
            ))}
          </select>
        </label>
        <label className="vka-feld">
          <span>Brand</span>
          <select className="grb-input" name="brand" defaultValue={brand ?? ""}>
            <option value="">Alle</option>
            {BRAND_KEYS.map((b) => (
              <option key={b} value={b}>
                {BRANDS[b].name}
              </option>
            ))}
          </select>
        </label>
        <label className="vka-feld">
          <span>Inhaber</span>
          <select className="grb-input" name="art" defaultValue={art ?? ""}>
            <option value="">Alle</option>
            <option value="mitarbeiter">Mitarbeiter</option>
            <option value="extern">Extern</option>
          </select>
        </label>
        <div className="vka-filter-knoepfe">
          <button className="grb-btn grb-btn-quiet" type="submit">
            Anzeigen
          </button>
        </div>
      </form>

      <div className="vka-kpis">
        <div className="vka-kpi">
          <span className="vka-legende">Aufrufe</span>
          <b>{zahl(g.aufrufe)}</b>
        </div>
        <div className="vka-kpi">
          <span className="vka-legende">Gespeicherte Kontakte</span>
          <b>{zahl(g.kontakte)}</b>
        </div>
        {WALLET_AKTIV ? (
          <div className="vka-kpi">
            <span className="vka-legende">Wallet hinzugefügt</span>
            <b>{zahl(g.wallet)}</b>
          </div>
        ) : (
          <div className="vka-kpi">
            <span className="vka-legende">Speicherquote</span>
            <b>{prozent(g.kontakte, g.aufrufe)}</b>
          </div>
        )}
        <div className="vka-kpi">
          <span className="vka-legende">Aktive Karten</span>
          <b>{zahl(aktiveKarten)}</b>
        </div>
      </div>

      <section className="vka-abschnitt">
        <h2>Aufrufe je {woche ? "Woche" : "Tag"}</h2>
        {g.aufrufe === 0 ? <p className="vka-leer">Im Zeitraum noch keine Aufrufe.</p> : <VerlaufDiagramm punkte={verlauf} einheit={woche ? "Woche" : "Tag"} />}
      </section>

      <section className="vka-abschnitt">
        <h2>Herkunft der Aufrufe</h2>
        {g.aufrufe > 0 && (
          <div className="vka-balken" style={{ gap: 2, border: "none" }} aria-hidden="true">
            {QUELLEN.filter((q) => g.quelle[q.key] > 0).map((q) => (
              <span key={q.key} style={{ width: `${(g.quelle[q.key] / g.aufrufe) * 100}%`, background: q.farbe, borderRadius: 2 }} />
            ))}
          </div>
        )}
        <div className="vka-legende-zeile">
          {QUELLEN.map((q) => (
            <span key={q.key}>
              <i style={{ background: q.farbe }} />
              {q.label}: <b style={{ color: "var(--fg)" }}>{zahl(g.quelle[q.key])}</b> ({prozent(g.quelle[q.key], g.aufrufe)})
            </span>
          ))}
        </div>
      </section>

      <section className="vka-abschnitt">
        <h2>Je Brand</h2>
        <div className="vka-tabelle-wrap">
          <table className="grb-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th className="vka-zahl">Karten</th>
                <th className="vka-zahl">Aufrufe</th>
                <th className="vka-zahl">Kontakte</th>
                <th className="vka-zahl">QR</th>
                {NFC_AKTIV && <th className="vka-zahl">NFC</th>}
                <th className="vka-zahl">Link</th>
              </tr>
            </thead>
            <tbody>
              {a.jeBrand.map((b) => (
                <tr key={b.brand}>
                  <td>{BRANDS[b.brand].name}</td>
                  <td className="vka-zahl">{b.karten}</td>
                  <td className="vka-zahl">{zahl(b.summen.aufrufe)}</td>
                  <td className="vka-zahl">{zahl(b.summen.kontakte)}</td>
                  <Quellen s={b.summen} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="vka-abschnitt">
        <h2>Top-Karten</h2>
        <div className="vka-tabelle-wrap">
          <table className="grb-table">
            <thead>
              <tr>
                <th>Karte</th>
                <th>Brand</th>
                <th className="vka-zahl">Aufrufe</th>
                <th className="vka-zahl">Kontakte</th>
                <th className="vka-zahl">QR</th>
                {NFC_AKTIV && <th className="vka-zahl">NFC</th>}
                <th className="vka-zahl">Link</th>
              </tr>
            </thead>
            <tbody>
              {a.jeKarte.slice(0, 10).map((k) => (
                <tr key={k.id}>
                  <td>
                    <Link href={`/visitenkarten/karte/${k.id}`} style={{ textDecoration: "underline" }}>
                      {k.inhaber}
                    </Link>
                    {k.extern && <span className="vka-chip" style={{ marginLeft: 8 }}>Extern</span>}
                    {!k.aktiv && <span className="vka-chip" style={{ marginLeft: 8 }}>Inaktiv</span>}
                  </td>
                  <td>{BRANDS[k.brand].name}</td>
                  <td className="vka-zahl">{zahl(k.aufrufe)}</td>
                  <td className="vka-zahl">{zahl(k.kontakte)}</td>
                  <Quellen s={k} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="vka-abschnitt">
        <h2>Je Karteninhaber</h2>
        <div className="vka-tabelle-wrap">
          <table className="grb-table">
            <thead>
              <tr>
                <th>Karteninhaber</th>
                <th className="vka-zahl">Karten</th>
                <th className="vka-zahl">Aufrufe</th>
                <th className="vka-zahl">Kontakte</th>
                <th className="vka-zahl">QR</th>
                {NFC_AKTIV && <th className="vka-zahl">NFC</th>}
                <th className="vka-zahl">Link</th>
              </tr>
            </thead>
            <tbody>
              {a.jeInhaber.map((i) => (
                <tr key={i.inhaberId}>
                  <td>
                    {i.inhaber}
                    {i.extern && <span className="vka-chip" style={{ marginLeft: 8 }}>Extern</span>}
                  </td>
                  <td className="vka-zahl">{i.karten}</td>
                  <td className="vka-zahl">{zahl(i.summen.aufrufe)}</td>
                  <td className="vka-zahl">{zahl(i.summen.kontakte)}</td>
                  <Quellen s={i.summen} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ladeAlleInhaber, type InhaberMitKarten } from "@/lib/data/visitenkarten";
import { BRAND_KEYS, BRANDS, isBrandKey } from "@/lib/visitenkarten/brands";

export const dynamic = "force-dynamic";

type Such = { brand?: string; art?: string; status?: string; q?: string };

function passt(i: InhaberMitKarten, s: Such): boolean {
  if (s.art === "mitarbeiter" && i.extern) return false;
  if (s.art === "extern" && !i.extern) return false;
  const karten = i.karten.filter(
    (k) => (!isBrandKey(s.brand) || k.brand === s.brand) && (s.status === "aktiv" ? k.aktiv : s.status === "inaktiv" ? !k.aktiv : true)
  );
  if ((isBrandKey(s.brand) || s.status === "aktiv" || s.status === "inaktiv") && karten.length === 0) return false;
  const q = (s.q ?? "").trim().toLowerCase();
  if (q) {
    const heu = [i.vorname, i.nachname, ...i.karten.map((k) => `${k.slug} ${k.position ?? ""} ${k.email ?? ""}`)].join(" ").toLowerCase();
    if (!heu.includes(q)) return false;
  }
  return true;
}

/** E – Übersicht: alle Karteninhaber mit ihren Karten je Brand. */
export default async function VisitenkartenUebersicht({ searchParams }: { searchParams: Promise<Such> }) {
  const s = await searchParams;
  let alle: InhaberMitKarten[] = [];
  let fehler: string | null = null;
  try {
    alle = await ladeAlleInhaber();
  } catch (e) {
    fehler = e instanceof Error ? e.message : "Fehler beim Laden.";
  }
  const liste = alle.filter((i) => passt(i, s));
  const anzahlKarten = alle.reduce((n, i) => n + i.karten.length, 0);
  const aktiv = alle.reduce((n, i) => n + i.karten.filter((k) => k.aktiv).length, 0);
  const gefiltert = Boolean(s.brand || s.art || s.status || s.q);

  return (
    <div className="m-page vka-seite">
      <div className="m-hero vka-kopf">
        <div>
          <span className="grb-eyebrow">Büro und Personal</span>
          <h1 className="grb-h-h1 vka-titel">Visitenkarten</h1>
          <p className="vka-lede">
            {alle.length} Karteninhaber · {anzahlKarten} Karten · {aktiv} aktiv
          </p>
        </div>
        <div className="m-btnrow vka-knoepfe">
          <Link href="/visitenkarten/statistik" className="grb-btn grb-btn-quiet">
            Statistik
          </Link>
          <Link href="/visitenkarten/neu" className="grb-btn grb-btn-primary">
            <Icon name="plus" size={14} /> Neue Karte
          </Link>
        </div>
      </div>

      <form className="vka-filter" method="get" role="search">
        <label className="vka-feld vka-suche">
          <span>Suche</span>
          <input className="grb-input" type="search" name="q" defaultValue={s.q ?? ""} placeholder="Name, Adresse, Position" />
        </label>
        <label className="vka-feld">
          <span>Brand</span>
          <select className="grb-input" name="brand" defaultValue={s.brand ?? ""}>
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
          <select className="grb-input" name="art" defaultValue={s.art ?? ""}>
            <option value="">Alle</option>
            <option value="mitarbeiter">Mitarbeiter</option>
            <option value="extern">Extern</option>
          </select>
        </label>
        <label className="vka-feld">
          <span>Status</span>
          <select className="grb-input" name="status" defaultValue={s.status ?? ""}>
            <option value="">Alle</option>
            <option value="aktiv">Aktiv</option>
            <option value="inaktiv">Inaktiv</option>
          </select>
        </label>
        <div className="vka-filter-knoepfe">
          <button className="grb-btn grb-btn-quiet" type="submit">
            Filtern
          </button>
          {gefiltert && (
            <Link className="grb-btn grb-btn-ghost" href="/visitenkarten">
              Zurücksetzen
            </Link>
          )}
        </div>
      </form>

      {fehler ? (
        <p className="vka-fehler" role="alert">
          {fehler}
        </p>
      ) : liste.length === 0 ? (
        <div className="vka-leer">
          {alle.length === 0 ? (
            <>
              Noch keine Visitenkarten. <Link href="/visitenkarten/neu">Erste Karte anlegen</Link>
            </>
          ) : (
            "Keine Treffer für diese Filter."
          )}
        </div>
      ) : (
        <div className="vka-tabelle-wrap">
          <table className="grb-table vka-tabelle">
            <thead>
              <tr>
                <th>Karteninhaber</th>
                {BRAND_KEYS.map((b) => (
                  <th key={b}>{BRANDS[b].name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {liste.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span className="vka-name">
                      {i.vorname} {i.nachname}
                    </span>
                    {i.extern && <span className="vka-chip">Extern</span>}
                    {i.extern && !i.einwilligungAm && <span className="vka-chip vka-chip-warn">Einwilligung fehlt</span>}
                    {!i.extern && !i.mitarbeiterId && <span className="vka-chip">ohne Mitarbeiter</span>}
                  </td>
                  {BRAND_KEYS.map((b) => {
                    const k = i.karten.find((x) => x.brand === b);
                    return (
                      <td key={b} data-label={BRANDS[b].name}>
                        {k ? (
                          <Link href={`/visitenkarten/karte/${k.id}`} className="vka-karte">
                            <span className={`vka-punkt${k.aktiv ? " an" : ""}`} aria-hidden="true" />
                            <span>
                              {k.aktiv ? "Aktiv" : "Inaktiv"}
                              <small>{k.position ?? "ohne Position"}</small>
                            </span>
                          </Link>
                        ) : (
                          <Link
                            href={`/visitenkarten/neu?inhaber=${i.id}&brand=${b}`}
                            className="vka-anlegen"
                            aria-label={`Karte ${BRANDS[b].name} für ${i.vorname} ${i.nachname} anlegen`}
                          >
                            + anlegen
                          </Link>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

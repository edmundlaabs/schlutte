import type { Folie } from "@/lib/news/praesentationen";

/**
 * Darstellung einer Folie (titel, karten, zeilen, schritte, bild) – gemeinsam für NEWS, Release-Popup
 * und Onboarding. Aus PraesentationViewer.tsx herausgezogen, Markup unverändert (Klassen in news-praesentation.css).
 */
export function FolieAnsicht({ folie }: { folie: Folie }) {
  if (folie.art === "titel") {
    return (
      <section className="np-folie np-folie-titel">
        <p className="np-eyebrow">{folie.eyebrow}</p>
        <h2 className="np-titel np-titel-gross">{folie.titel}</h2>
        <p className="np-lead">{folie.lead}</p>
        {folie.fuss && <p className="np-folienfuss">{folie.fuss}</p>}
      </section>
    );
  }
  if (folie.art === "bild") {
    return (
      <section className="np-folie np-folie-bild">
        <div className="np-bild-text">
          <p className="np-eyebrow">{folie.eyebrow}</p>
          <h2 className="np-titel">{folie.titel}</h2>
          <ul className="np-liste">
            {folie.punkte.map((p) => (
              <li key={p.titel}><strong>{p.titel}</strong> {p.text}</li>
            ))}
          </ul>
          {folie.status && (
            <div className="np-status" aria-label="Die vier Status">
              <span className="np-chip is-ok">i. O.</span>
              <span className="np-chip is-mangel">Mangel</span>
              <span className="np-chip is-fehlt">fehlt</span>
              <span className="np-chip is-np">nicht prüfbar</span>
            </div>
          )}
        </div>
        <figure className="np-bild">
          {/* eslint-disable-next-line @next/next/no-img-element -- statisches Bild, bewusst ohne next/image */}
          <img src={folie.bild.src} alt={folie.bild.alt} />
          {folie.bild.hinweis && <figcaption>{folie.bild.hinweis}</figcaption>}
        </figure>
      </section>
    );
  }
  return (
    <section className={`np-folie np-folie-${folie.art}`}>
      <p className="np-eyebrow">{folie.eyebrow}</p>
      <h2 className="np-titel">{folie.titel}</h2>
      <div className={`np-${folie.art}`}>
        {folie.punkte.map((p, i) => (
          <div key={p.titel} className="np-element" style={{ animationDelay: `${i * 70}ms` }}>
            {folie.art === "schritte" && <span className="np-nr">{i + 1}</span>}
            {p.label && <span className="np-label">{p.label}</span>}
            <h3>{p.titel}</h3>
            <p>{p.text}</p>
          </div>
        ))}
      </div>
      {folie.fuss && <p className="np-folienfuss">{folie.fuss}</p>}
    </section>
  );
}

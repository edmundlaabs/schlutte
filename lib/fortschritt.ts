/**
 * lib/fortschritt.ts
 * Zentrale Fortschrittsanzeige (1.12.1): Alles, was spürbar dauert (PDF erzeugen/laden, Fotos hochladen, Synchronisieren,
 * Export, Server-Aktionen), meldet sich hier an. `FortschrittAnzeige` (im Root-Layout) zeigt dann unten eine Karte mit
 * Titel, aktuellem Schritt, Balken und Prozent, oben läuft ein dünner Balken mit.
 *
 * Echter Fortschritt kommt über `melde()`/`anteil()`. Zwischen zwei Meldungen (und bei Aktionen ohne Zwischenstände) kriecht
 * die Anzeige langsam weiter, erreicht aber nie 100 %, solange die Aktion läuft – 100 % gibt es erst bei `fertig()`.
 *
 * Bewusst ohne React-Context: auch Code in `lib/` (Sync, PDF-Generator) kann melden, ohne Props durchzureichen.
 */

export type VorgangStand = {
  id: number;
  titel: string;
  schritt: string;
  /** Zuletzt gemeldeter echter Fortschritt 0–100. */
  gemeldet: number;
  /** Zeitpunkt der letzten Meldung (für das Weiterkriechen). */
  gemeldetAt: number;
  startAt: number;
  /** Erwartete Dauer ohne Meldungen (steuert das Kriechen). */
  dauerMs: number;
  status: "laeuft" | "fertig" | "fehler";
  endeAt: number | null;
  /** Nur oben als dünner Balken (z. B. Seitenwechsel), keine Karte. */
  leise: boolean;
};

export type Vorgang = {
  /** Echter Fortschritt 0–100 (wird nie kleiner), optional mit neuem Schritt-Text. */
  melde(prozent: number, schritt?: string): void;
  /** Nur den Schritt-Text ändern. */
  schritt(text: string): void;
  /** „i von n erledigt“ → Prozent; Text z. B. „Foto 3 von 12“. */
  anteil(erledigt: number, gesamt: number, schritt?: string): void;
  /** Teilbereich: Meldungen 0–100 des Unter-Vorgangs landen zwischen `von` und `bis` dieses Vorgangs. */
  bereich(von: number, bis: number): Vorgang;
  fertig(): void;
  fehler(): void;
};

type Optionen = { dauerMs?: number; leise?: boolean; schritt?: string };

let naechsteId = 1;
let vorgaenge: VorgangStand[] = [];
const hoerer = new Set<() => void>();

function aendern(id: number, f: (v: VorgangStand) => VorgangStand) {
  let geaendert = false;
  vorgaenge = vorgaenge.map((v) => {
    if (v.id !== id || v.status !== "laeuft") return v;
    geaendert = true;
    return f(v);
  });
  if (geaendert) melden();
}

function melden() {
  for (const h of hoerer) h();
}

/** Nach dem Ende kurz 100 % zeigen, dann entfernen. */
function aufraeumen(id: number, nachMs: number) {
  setTimeout(() => {
    vorgaenge = vorgaenge.filter((v) => v.id !== id);
    melden();
  }, nachMs);
}

const klemme = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

function handle(id: number, von = 0, bis = 100): Vorgang {
  const abbilden = (p: number) => von + ((bis - von) * klemme(p)) / 100;
  const istGanz = von === 0 && bis === 100;
  const melde = (prozent: number, schritt?: string) => {
    const ziel = abbilden(prozent);
    aendern(id, (v) => ({ ...v, gemeldet: Math.max(v.gemeldet, ziel), gemeldetAt: Date.now(), schritt: schritt ?? v.schritt }));
  };
  return {
    melde,
    schritt: (text) => aendern(id, (v) => ({ ...v, schritt: text })),
    anteil: (erledigt, gesamt, schritt) => melde(gesamt > 0 ? (erledigt / gesamt) * 100 : 100, schritt),
    bereich: (a, b) => handle(id, abbilden(a), abbilden(b)),
    fertig: () => {
      // Ein Unterbereich beendet nicht den ganzen Vorgang, sondern füllt nur seinen Teil.
      if (!istGanz) return melde(100);
      aendern(id, (v) => ({ ...v, gemeldet: 100, status: "fertig", endeAt: Date.now() }));
      aufraeumen(id, 700);
    },
    fehler: () => {
      if (!istGanz) return;
      aendern(id, (v) => ({ ...v, status: "fehler", endeAt: Date.now() }));
      aufraeumen(id, 1200);
    },
  };
}

/** Startet einen sichtbaren Vorgang. Immer mit `fertig()` oder `fehler()` beenden – oder `mitFortschritt` verwenden. */
export function starteVorgang(titel: string, opt: Optionen = {}): Vorgang {
  const id = naechsteId++;
  const jetzt = Date.now();
  vorgaenge = [
    ...vorgaenge,
    { id, titel, schritt: opt.schritt ?? "", gemeldet: 0, gemeldetAt: jetzt, startAt: jetzt, dauerMs: opt.dauerMs ?? 6000, status: "laeuft", endeAt: null, leise: !!opt.leise },
  ];
  melden();
  return handle(id);
}

/** Führt `fn` mit sichtbarem Fortschritt aus; beendet den Vorgang auch bei Fehlern. */
export async function mitFortschritt<T>(titel: string, fn: (v: Vorgang) => Promise<T>, opt?: Optionen): Promise<T> {
  const v = starteVorgang(titel, opt);
  try {
    const r = await fn(v);
    v.fertig();
    return r;
  } catch (e) {
    v.fehler();
    throw e;
  }
}

/** Unterbereich, falls ein Vorgang übergeben wurde (für optionale Parameter in lib-Funktionen). */
export const teil = (v: Vorgang | undefined, von: number, bis: number): Vorgang | undefined => v?.bereich(von, bis);

// ── Lesen (für die Anzeige) ──

export function abonnieren(h: () => void): () => void {
  hoerer.add(h);
  return () => hoerer.delete(h);
}

export const alleVorgaenge = (): VorgangStand[] => vorgaenge;
const LEER: VorgangStand[] = [];
export const keineVorgaenge = (): VorgangStand[] => LEER;

/**
 * Angezeigter Prozentwert: gemeldeter Wert plus langsames Weiterkriechen seit der letzten Meldung.
 * Ohne Meldung kriecht es Richtung 90 %, mit Meldung höchstens 20 Punkte weiter (max. 95 %), solange es läuft.
 */
export function anzeigeProzent(v: VorgangStand, jetzt = Date.now()): number {
  if (v.status !== "laeuft") return v.gemeldet >= 100 || v.status === "fertig" ? 100 : v.gemeldet;
  const decke = v.gemeldet <= 0 ? 90 : Math.min(95, v.gemeldet + 20);
  if (decke <= v.gemeldet) return v.gemeldet;
  const tau = Math.max(800, v.dauerMs / 2.5);
  const t = jetzt - v.gemeldetAt;
  return v.gemeldet + (decke - v.gemeldet) * (1 - Math.exp(-t / tau));
}

// ── Hilfen für Downloads ──

const mb = (n: number) => (n / 1_048_576).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Liest den Antwortkörper als Blob und meldet dabei den Download-Fortschritt (Bytes / Content-Length). Ohne Längenangabe
 * oder ohne Stream-Unterstützung wird einfach gelesen (die Anzeige kriecht dann).
 */
export async function leseMitFortschritt(r: Response, v: Vorgang | undefined, text = (geladen: string, gesamt: string) => `${geladen} von ${gesamt} MB`): Promise<Blob> {
  const gesamt = Number(r.headers.get("content-length")) || 0;
  const reader = v && gesamt > 0 ? r.body?.getReader() : undefined;
  if (!v || !reader) return r.blob();
  const teile: Uint8Array[] = [];
  let geladen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    teile.push(value);
    geladen += value.length;
    v.melde((geladen / gesamt) * 100, text(mb(geladen), mb(gesamt)));
  }
  return new Blob(teile as BlobPart[], { type: r.headers.get("content-type") ?? "" });
}

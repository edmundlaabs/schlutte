/**
 * höllental-Finishes für das QR-Wallpaper B2.3 „Lack vollflächig“.
 * Quelle: public/visitenkarten/hoellental/finishes.json (aus dem Paket „hoellental-wallpaper-grafiken“).
 * Schrift-, QR- und Logofarbe hängen fest am Finish und sind im Admin nicht wählbar.
 * Reine Daten, ohne Server-Abhängigkeiten (auch in Client-Komponenten und Tests nutzbar).
 */
import daten from "../../public/visitenkarten/hoellental/finishes.json" with { type: "json" };

export const FINISH_KEYS = ["dust", "sand", "earth", "chocolate", "plant", "ocean", "shadow"] as const;
export type FinishKey = (typeof FINISH_KEYS)[number];
export const STANDARD_FINISH: FinishKey = "shadow";

export type Geraet = "iphone" | "android";
export const GERAETE: readonly Geraet[] = ["iphone", "android"];

export type Finish = {
  id: FinishKey;
  name: string;
  /** Grundton der Lackfläche (Farbfeld in der Auswahl) */
  hex: string;
  /** Texturdateien unter /public, je Gerät */
  textur: Record<Geraet, string>;
  /** Name, QR-Module */
  text: string;
  /** Overline, Kurzadresse */
  text2: string;
  /** Logodatei unter /public */
  logo: string;
};

type Roh = {
  id: string;
  name: string;
  hex: string;
  textur: { iphone: string; android: string };
  schrift_und_qr: string;
  sekundaertext: string;
  logo: string;
};

const BASIS = "/visitenkarten/hoellental/";

export function isFinishKey(v: unknown): v is FinishKey {
  return typeof v === "string" && (FINISH_KEYS as readonly string[]).includes(v);
}

function zuFinish(r: Roh): Finish {
  if (!isFinishKey(r.id)) throw new Error(`finishes.json: unbekanntes Finish „${r.id}“`);
  return {
    id: r.id,
    name: r.name,
    hex: r.hex,
    textur: { iphone: BASIS + r.textur.iphone, android: BASIS + r.textur.android },
    text: r.schrift_und_qr,
    text2: r.sekundaertext,
    logo: BASIS + r.logo,
  };
}

const LISTE: Finish[] = (daten.finishes as Roh[]).map(zuFinish);

/** Alle Finishes in der Reihenfolge der Konfiguration (hell → dunkel). */
export const FINISHES: readonly Finish[] = LISTE;

export function finish(key: FinishKey): Finish {
  const f = LISTE.find((x) => x.id === key);
  if (!f) throw new Error(`Finish „${key}“ fehlt in finishes.json`);
  return f;
}

export function isGeraet(v: unknown): v is Geraet {
  return v === "iphone" || v === "android";
}

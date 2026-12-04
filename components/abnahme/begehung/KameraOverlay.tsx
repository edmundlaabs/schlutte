"use client";

import { useEffect, useRef, useState } from "react";
import { einzelbild, verarbeiteAufnahme } from "@/lib/abnahme/offline/aufnahme";

/** Höchstens so viele Aufnahmen gleichzeitig in Arbeit (je Bild bis ~50 MB Speicher auf dem Gerät). */
const MAX_OFFEN = 3;

/**
 * Eigene Kameraansicht mit „Abbrechen“ während der Aufnahme. Mehrere Fotos nacheinander möglich;
 * „Fertig“ übergibt alle, „Abbrechen“ verwirft sie. Ohne Kamerazugriff (oder Browser ohne getUserMedia)
 * wird stattdessen `onFallback` aufgerufen (System-Kamera über das Dateifeld).
 * Der Auslöser reagiert sofort (Blitz, Zähler); JPEG und Verkleinerung laufen im Hintergrund, „Fertig“ wartet auf Reste.
 */
export function KameraOverlay({ onFertig, onAbbrechen, onFallback }: {
  onFertig: (dateien: File[]) => void;
  onAbbrechen: () => void;
  onFallback: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fallback = useRef(onFallback);
  useEffect(() => {
    fallback.current = onFallback;
  }, [onFallback]);
  const [bereit, setBereit] = useState(false);
  const [anzahl, setAnzahl] = useState(0);
  const [offen, setOffen] = useState(0);
  const [speichert, setSpeichert] = useState(false);
  const [fehler, setFehler] = useState("");
  const [blitz, setBlitz] = useState(false);
  const auftraege = useRef<Promise<File | null>[]>([]);
  const gemountet = useRef(true);
  useEffect(() => {
    gemountet.current = true;
    return () => {
      gemountet.current = false;
    };
  }, []);

  useEffect(() => {
    let aktiv = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      fallback.current();
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } }, audio: false })
      .then((s) => {
        if (!aktiv) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setBereit(true)).catch(() => setBereit(true));
        }
      })
      .catch(() => {
        if (aktiv) fallback.current();
      });
    return () => {
      aktiv = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  function ausloesen() {
    const v = video.current;
    if (!v || !v.videoWidth || offen >= MAX_OFFEN || speichert) return;
    setBlitz(true);
    window.setTimeout(() => setBlitz(false), 120);
    setAnzahl((n) => n + 1);
    setOffen((n) => n + 1);
    setFehler("");
    const auftrag = einzelbild(v)
      .then(verarbeiteAufnahme)
      .then(
        (f): File | null => f,
        (): File | null => {
          if (gemountet.current) {
            setAnzahl((n) => n - 1);
            setFehler("Ein Foto konnte nicht gespeichert werden, bitte noch einmal auslösen.");
          }
          return null;
        }
      )
      .finally(() => {
        if (gemountet.current) setOffen((n) => n - 1);
      });
    auftraege.current.push(auftrag);
  }

  async function fertig() {
    setSpeichert(true);
    const dateien = (await Promise.all(auftraege.current)).filter((f): f is File => f !== null);
    if (!gemountet.current) return;
    setSpeichert(false);
    if (dateien.length) onFertig(dateien);
  }

  return (
    <div className="abn-kamera" role="dialog" aria-modal="true" aria-label="Foto aufnehmen">
      <video ref={video} className="abn-kamera-video" playsInline muted autoPlay />
      {blitz && <div className="abn-kamera-blitz" aria-hidden />}
      {fehler && <div className="abn-kamera-fehler" role="alert">{fehler}</div>}
      <div className="abn-kamera-leiste">
        <button type="button" className="abn-kamera-btn" onClick={onAbbrechen}>Abbrechen</button>
        <button type="button" className="abn-kamera-ausloeser" aria-label="Foto aufnehmen" disabled={!bereit || speichert || offen >= MAX_OFFEN} onClick={ausloesen}>
          {anzahl > 0 && <span className="abn-kamera-zahl">{anzahl}</span>}
        </button>
        <button type="button" className="abn-kamera-btn" disabled={anzahl === 0 || speichert} onClick={() => void fertig()}>
          {speichert ? "Speichert …" : `Fertig${anzahl > 0 ? ` (${anzahl})` : ""}`}
        </button>
      </div>
    </div>
  );
}

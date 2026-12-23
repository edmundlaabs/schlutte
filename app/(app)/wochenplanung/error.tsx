"use client";

import { Ladefehler } from "@/components/ui/Ladefehler";

export default function Fehler({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <Ladefehler error={error} erneut={() => unstable_retry()} titel="Wochenplanung konnte nicht geladen werden" />;
}

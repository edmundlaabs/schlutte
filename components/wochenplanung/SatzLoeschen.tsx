"use client";

import { arbeitszeitLoeschen } from "@/app/(app)/wochenplanung/einstellungen/actions";
import { LoeschButton } from "@/components/urlaub/AktionsForm";

export function SatzLoeschen({ employeeId, gueltigAb, text }: { employeeId: string | null; gueltigAb: string; text: string }) {
  return <LoeschButton action={() => arbeitszeitLoeschen(employeeId, gueltigAb)} text={text} />;
}

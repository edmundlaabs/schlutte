import { redirect } from "next/navigation";

/** Der Regiebericht wird wie die Begehung offline-fähig erfasst: gleiche Client-Shell; ?neu=regie öffnet dort das Formular „Neuer Regiebericht“. */
export default function RegiePage() {
  redirect("/abnahme/begehung?neu=regie");
}

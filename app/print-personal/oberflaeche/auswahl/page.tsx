import { notFound } from "next/navigation";
import { OberflaecheSheets } from "@/components/print/OberflaecheSheets";
import { PrintToolbar } from "@/components/print/PrintToolbar";
import { getOberflaecheSammeldruck } from "@/lib/data/documents";

/**
 * Sammeldruck mehrerer Auftragsoberflächen-Labels: `?l=<id>:<anzahl>,<id>:<anzahl>`.
 * Alle Labels laufen fortlaufend über die Blätter (2 je A4 quer), Reihenfolge wie in der Auswahl.
 */
export default async function OberflaecheAuswahlPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ l?: string }>;
}) {
  const { l } = await searchParams;
  const auswahl = (l ?? "")
    .split(",")
    .map((part) => {
      const [id, n] = part.split(":");
      return { id: (id ?? "").trim(), count: parseInt(n ?? "", 10) };
    })
    .filter((a) => /^[0-9a-f-]{36}$/i.test(a.id));
  if (auswahl.length === 0) notFound();

  const { labels, commissionNo } = await getOberflaecheSammeldruck(auswahl);
  if (labels.length === 0) notFound();

  return (
    <>
      <PrintToolbar backUrl={commissionNo ? `/personal/oberflaeche/${commissionNo}` : "/personal/oberflaeche"} />
      <OberflaecheSheets labels={labels} />
    </>
  );
}

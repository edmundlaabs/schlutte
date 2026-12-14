import { notFound } from "next/navigation";
import { OberflaecheSheets, labelsForDocument } from "@/components/print/OberflaecheSheets";
import { PrintToolbar } from "@/components/print/PrintToolbar";
import { getOberflaechePrintDataByDocId } from "@/lib/data/documents";

export default async function OberflaecheDocPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getOberflaechePrintDataByDocId(id);
  if (!data) notFound();

  return (
    <>
      <PrintToolbar backUrl={`/personal/oberflaeche/${data.commissionNo}`} />
      <OberflaecheSheets labels={labelsForDocument(data.formData)} />
    </>
  );
}

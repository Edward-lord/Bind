import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { loadExportData } from "@/lib/export-data";
import { buildWorkbook } from "@/lib/export-xlsx";
import { sectorCache } from "@/lib/secteur-cache";

export const maxDuration = 60;

export const GET = handle(async () => {
  await requireUser();
  const sector = [...sectorCache.values()].flatMap((v) => v.items);
  const buf = await buildWorkbook(await loadExportData(sector));
  const name = `CATch_prospection_${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}"` } });
});

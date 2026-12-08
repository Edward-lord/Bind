import { db, selectAll } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const FIELDS = "id,company,competitors,status,kind,overlap,cat_status,cat_account,cat_owner,segment,segment_type,sector,sub_sector,business_line,priority,score,confidence,summary,evidence_count,verified_count,pipeline_status,assessed_at,registry";

export const GET = handle(async () => {
  await requireUser();
  const rows = await selectAll((f, t) => db().from("targets").select(FIELDS).order("score", { ascending: false }).range(f, t));
  return ok({ targets: rows });
});

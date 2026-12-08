import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { competitorSynthesisData } from "@/lib/analysis";
import { createJob } from "@/lib/jobs";
import { db } from "@/lib/db";

export const maxDuration = 30;

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const { force } = await readJson<{ force?: boolean }>(req, 1000);
  const { competitor, data, hash } = await competitorSynthesisData(id);
  const { data: cur } = await db().from("competitors").select("insights_hash").eq("id", id).single();
  if (!force && (cur as { insights_hash: string | null } | null)?.insights_hash === hash) return ok({ cached: true });
  const job = await createJob("synthese_concurrent", data, { subject: competitor.name, userId: user.id, meta: { competitor_id: id, hash } });
  return ok({ job_id: job.id });
});

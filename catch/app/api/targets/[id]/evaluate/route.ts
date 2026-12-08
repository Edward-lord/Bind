import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { startEvaluation } from "@/lib/analysis";

export const maxDuration = 60;

/** « Recalculer » : relance l'évaluation d'une entreprise avec les règles en vigueur. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const ids = await startEvaluation(user.id, { force: true, ids: [id] });
  if (!ids.length) return fail(409, "Une évaluation est déjà en attente pour cette entreprise.");
  return ok({ job_id: ids[0] });
});

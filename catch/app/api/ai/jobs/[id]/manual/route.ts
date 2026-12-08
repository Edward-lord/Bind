import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getJob, submitResult, ResultValidationError, canTransition, MAX_RESULT_BYTES } from "@/lib/jobs";
import { extractJson } from "@/lib/prompts";

export const maxDuration = 60;

/** Mode manuel : l'utilisateur colle la réponse JSON obtenue dans claude.ai ; elle est validée comme celle du poste. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) return fail(404, "Tâche introuvable.");
  if (!canTransition(job.status, "terminee")) return fail(409, "Cette tâche est déjà terminée.");
  const { text } = await readJson<{ text?: string }>(req, MAX_RESULT_BYTES + 10_000);
  let raw: unknown;
  try {
    raw = extractJson(String(text ?? ""));
  } catch {
    return fail(422, "La réponse collée n'est pas un JSON valide. Copiez uniquement l'objet JSON renvoyé par Claude.");
  }
  try {
    const result = await submitResult(job, raw);
    return ok({ ok: true, result });
  } catch (e) {
    if (e instanceof ResultValidationError) return fail(422, e.message);
    throw e;
  }
});

import { handle, ok, fail, readJson } from "@/lib/api";
import { failJob, getJob, submitResult, ResultValidationError, MAX_RESULT_BYTES } from "@/lib/jobs";
import { workerGuard, touchWorker } from "@/lib/worker-route";

export const maxDuration = 60;

/** Poste Claude : renvoie le résultat ({result}) ou l'échec ({error}) d'une tâche. 422 si non conforme. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const denied = await workerGuard(req);
  if (denied) return denied;
  await touchWorker();
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) return fail(404, "Tâche introuvable.");
  if (job.status === "terminee") return fail(409, "Tâche déjà terminée.");
  const body = await readJson<{ result?: unknown; error?: string; final?: boolean }>(req, MAX_RESULT_BYTES + 10_000);
  if (body.error) {
    await failJob(id, `Poste Claude : ${String(body.error).slice(0, 1500)}`);
    return ok({ ok: true, status: "erreur" });
  }
  try {
    await submitResult(job, body.result);
    return ok({ ok: true, status: "terminee" });
  } catch (e) {
    if (e instanceof ResultValidationError) {
      if (body.final) await failJob(id, e.message);
      return fail(422, e.message);
    }
    throw e;
  }
});

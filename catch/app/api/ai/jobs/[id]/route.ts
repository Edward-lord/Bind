import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getJob, jobPrompt, workerState } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const job = await getJob(id);
  if (!job) return fail(404, "Tâche introuvable.");
  const withPrompt = new URL(req.url).searchParams.get("prompt") === "1";
  return ok({
    job: { id: job.id, kind: job.kind, subject: job.subject, status: job.status, result: job.result, error: job.error, created_at: job.created_at, finished_at: job.finished_at, attempts: job.attempts },
    prompt: withPrompt ? jobPrompt(job) : undefined,
    worker: await workerState(),
  });
});

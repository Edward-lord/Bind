import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assistantData } from "@/lib/assistant";
import { createJob, workerState } from "@/lib/jobs";

export const maxDuration = 30;

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{ question?: string; history?: { role: string; content: string }[] }>(req, 60_000);
  const question = String(body.question ?? "").trim();
  if (!question) return fail(400, "Posez une question.");
  const data = await assistantData(question, Array.isArray(body.history) ? body.history : []);
  const job = await createJob("chat", data as unknown as Record<string, unknown>, { subject: question.slice(0, 80), userId: user.id });
  return ok({ job_id: job.id, worker: await workerState() });
});

import { handle, ok } from "@/lib/api";
import { claimNext, jobPrompt } from "@/lib/jobs";
import { workerGuard, touchWorker } from "@/lib/worker-route";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

/** Poste Claude : réserve la prochaine tâche et renvoie le prompt complet à exécuter. */
export const GET = handle(async (req: Request) => {
  const denied = await workerGuard(req);
  if (denied) return denied;
  await touchWorker();
  const job = await claimNext();
  if (!job) return ok({ job: null });
  return ok({
    job: {
      id: job.id,
      kind: job.kind,
      model: job.input.model,
      allow_web: false, // les outils web ne servent qu'à la collecte ; aucune tâche d'analyse n'en a besoin
      prompt: jobPrompt(job),
      attempts: job.attempts,
    },
  });
});

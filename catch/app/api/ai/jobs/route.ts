import { db, must } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { queueCounts, workerState } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/** État de la file et du poste Claude, + dernières tâches. */
export const GET = handle(async (req: Request) => {
  await requireUser();
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  let q = db().from("ai_jobs").select("id,kind,subject,status,error,attempts,created_at,started_at,finished_at").order("created_at", { ascending: false }).limit(Number(url.searchParams.get("limit") ?? 30));
  if (status) q = q.eq("status", status);
  const [jobs, queue, worker] = await Promise.all([q, queueCounts(), workerState()]);
  return ok({ jobs: must(jobs, "la file"), queue, worker });
});

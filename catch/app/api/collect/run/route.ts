import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { runCollectTask, type CollectTask, type Competitor } from "@/lib/collect";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  await requireUser();
  const { competitor_id, task } = await readJson<{ competitor_id?: string; task?: CollectTask }>(req, 50_000);
  if (!task || !["site", "news", "boamp", "ted", "web"].includes(task.type)) return fail(400, "Tâche de collecte invalide.");
  const c = must(await db().from("competitors").select("id,name,website").eq("id", String(competitor_id)).maybeSingle(), "concurrent") as Competitor | null;
  if (!c) return fail(404, "Concurrent introuvable.");
  return ok(await runCollectTask(c, task));
});

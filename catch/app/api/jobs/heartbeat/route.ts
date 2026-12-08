import { handle, ok, readJson } from "@/lib/api";
import { queueCounts } from "@/lib/jobs";
import { workerGuard, touchWorker } from "@/lib/worker-route";

/** Signal de présence du poste Claude (toutes les 30 s). */
export const POST = handle(async (req: Request) => {
  const denied = await workerGuard(req);
  if (denied) return denied;
  const body = await readJson<{ version?: string; host?: string }>(req, 5_000);
  await touchWorker({ version: String(body.version ?? "").slice(0, 20), host: String(body.host ?? "").slice(0, 60) });
  return ok({ ok: true, queue: await queueCounts() });
});

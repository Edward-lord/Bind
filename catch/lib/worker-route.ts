import "server-only";
import { fail, rateLimit, clientIp } from "./api";
import { checkWorkerToken } from "./worker-auth";
import { db } from "./db";

/** Garde des routes /api/jobs/* : jeton du poste Claude + limitation de débit. Renvoie une réponse d'erreur ou null. */
export async function workerGuard(req: Request): Promise<Response | null> {
  if (!rateLimit(`worker:${clientIp(req)}`, 240, 60_000)) return fail(429, "Trop de requêtes du poste Claude.");
  if (!(await checkWorkerToken(req.headers.get("authorization")))) {
    await new Promise((r) => setTimeout(r, 300));
    return fail(401, "Jeton du poste Claude absent ou incorrect.");
  }
  return null;
}

export async function touchWorker(info?: Record<string, unknown>): Promise<void> {
  await db().from("worker_status").upsert({ id: "main", last_seen: new Date().toISOString(), ...(info ? { info } : {}) });
}

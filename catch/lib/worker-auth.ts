import "server-only";
import { env } from "./env";
import { sha256Hex, timingSafeEqualStr } from "./crypto";
import { getSetting } from "./settings";

/** Vérifie « Authorization: Bearer <WORKER_TOKEN> » (variable d'environnement ou jeton généré dans Paramètres). */
export async function checkWorkerToken(header: string | null): Promise<boolean> {
  const m = (header ?? "").match(/^Bearer\s+(\S{16,512})$/);
  if (!m) return false;
  return workerTokenMatches(m[1], env("WORKER_TOKEN"), await getSetting<string | null>("worker_token_hash", null));
}

/** Comparaison en temps constant contre le jeton d'environnement et/ou le hash du jeton généré. */
export async function workerTokenMatches(token: string, envToken: string | undefined, storedHash: string | null): Promise<boolean> {
  let ok = false;
  if (envToken) ok = timingSafeEqualStr(token, envToken) || ok;
  if (storedHash) ok = timingSafeEqualStr(await sha256Hex(token), storedHash) || ok;
  return ok;
}

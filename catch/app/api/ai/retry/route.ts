import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { retryErrored } from "@/lib/jobs";

/** Relance les tâches en erreur (toutes, ou celles listées). */
export const POST = handle(async (req: Request) => {
  await requireUser();
  const { ids } = await readJson<{ ids?: string[] }>(req, 50_000);
  return ok({ retried: await retryErrored(Array.isArray(ids) ? ids.slice(0, 500) : undefined) });
});

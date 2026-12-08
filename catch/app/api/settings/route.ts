import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { envStatus, mailConfigured } from "@/lib/env";
import { getCatProfile, getManualClients, getSetting, setSetting, DEFAULT_CAT_PROFILE } from "@/lib/settings";
import { queueCounts, workerState } from "@/lib/jobs";
import { recomputeTargets } from "@/lib/targets-db";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireUser();
  const [profile, clients, tokenInfo, queue, worker] = await Promise.all([getCatProfile(), getManualClients(), getSetting<{ created_at: string } | null>("worker_token_meta", null), queueCounts(), workerState()]);
  return ok({ env: envStatus(), mailConfigured: mailConfigured(), profile, defaultProfile: DEFAULT_CAT_PROFILE, clients, workerToken: tokenInfo, queue, worker, user });
});

export const PUT = handle(async (req: Request) => {
  await requireUser();
  const body = await readJson<{ profile?: string; clients?: string[] }>(req, 100_000);
  if (typeof body.profile === "string") await setSetting("cat_profile", body.profile.slice(0, 8000));
  if (Array.isArray(body.clients)) {
    await setSetting("cat_clients", [...new Set(body.clients.map((c) => String(c).trim().slice(0, 160)).filter(Boolean))].slice(0, 1000));
    await recomputeTargets();
  }
  return ok({ ok: true });
});

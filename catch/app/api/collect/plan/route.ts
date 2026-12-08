import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { planCollect, type Competitor } from "@/lib/collect";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  await requireUser();
  const { competitor_id } = await readJson<{ competitor_id?: string }>(req, 2_000);
  const c = must(await db().from("competitors").select("id,name,website").eq("id", String(competitor_id)).maybeSingle(), "concurrent") as Competitor | null;
  if (!c) return fail(404, "Concurrent introuvable.");
  return ok({ tasks: await planCollect(c) });
});

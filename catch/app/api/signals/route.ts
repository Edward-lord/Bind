import { db, must } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser();
  const since = new Date(Date.now() - 90 * 86400_000).toISOString();
  const rows = must(await db().from("signals").select("id,competitor_id,competitor_name,kind,title,url,source,published_at,seen").gte("published_at", since).order("published_at", { ascending: false }).limit(1500), "signaux");
  const comps = must(await db().from("competitors").select("id,name").order("name"), "concurrents");
  return ok({ signals: rows, competitors: comps });
});

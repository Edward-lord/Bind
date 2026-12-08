import { db, must } from "@/lib/db";
import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { recomputeTargets } from "@/lib/targets-db";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const c = must(await db().from("competitors").select("*").eq("id", id).maybeSingle(), "concurrent");
  if (!c) return fail(404, "Concurrent introuvable.");
  const docs = must(await db().from("documents").select("id,source,url,title,published_at,analyzed_hash,created_at").eq("competitor_id", id).order("created_at", { ascending: false }).limit(300), "documents");
  const mentions = must(await db().from("mentions").select("company,relation,strength,verified,quote,documents(url,title,source)").eq("competitor_id", id).order("verified", { ascending: false }).limit(400), "mentions");
  const signals = must(await db().from("signals").select("kind,title,url,source,published_at").eq("competitor_id", id).order("published_at", { ascending: false }).limit(20), "signaux");
  const job = must(await db().from("ai_jobs").select("id,status,error").eq("kind", "synthese_concurrent").contains("input", { meta: { competitor_id: id } }).order("created_at", { ascending: false }).limit(1), "la file") as unknown[];
  return ok({ competitor: c, documents: docs, mentions, signals, job: job[0] ?? null });
});

/** Supprime un concurrent : purge documents, mentions et signaux, puis retire son nom des cibles
 *  (une entreprise sans autre concurrent est supprimée). */
export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  must(await db().from("mentions").delete().eq("competitor_id", id), "mentions");
  must(await db().from("documents").delete().eq("competitor_id", id), "documents");
  must(await db().from("competitors").delete().eq("id", id), "concurrent");
  const r = await recomputeTargets();
  return ok({ ok: true, targets: r.count });
});

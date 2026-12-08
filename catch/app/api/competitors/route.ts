import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { normName } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser();
  const comps = must(await db().from("competitors").select("id,name,website,sectors,activities,known_clients,insights,last_collected_at,created_at").order("name"), "concurrents") as Record<string, unknown>[];
  const out = [];
  for (const c of comps) {
    const [docs, pending, ments, ver] = await Promise.all([
      db().from("documents").select("id", { count: "exact", head: true }).eq("competitor_id", c.id as string),
      db().from("documents").select("id", { count: "exact", head: true }).eq("competitor_id", c.id as string).is("analyzed_hash", null),
      db().from("mentions").select("id", { count: "exact", head: true }).eq("competitor_id", c.id as string).in("relation", ["client", "signal_prospect"]),
      db().from("mentions").select("id", { count: "exact", head: true }).eq("competitor_id", c.id as string).in("relation", ["client", "signal_prospect"]).eq("verified", true),
    ]);
    out.push({ ...c, documents: docs.count ?? 0, pending: pending.count ?? 0, mentions: ments.count ?? 0, verified: ver.count ?? 0 });
  }
  return ok({ competitors: out });
});

export const POST = handle(async (req: Request) => {
  await requireUser();
  const body = await readJson<{ name?: string; website?: string }>(req, 5_000);
  const name = String(body.name ?? "").trim().slice(0, 120);
  if (!name) return fail(400, "Indiquez le nom du concurrent.");
  let website = String(body.website ?? "").trim();
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    try { website = new URL(website).origin; } catch { return fail(400, "Adresse du site invalide."); }
  }
  const { data, error } = await db().from("competitors").insert({ name, name_norm: normName(name), website: website || null }).select("id").single();
  if (error) return fail(error.code === "23505" ? 409 : 500, error.code === "23505" ? "Ce concurrent existe déjà." : error.message);
  return ok({ id: (data as { id: string }).id });
});

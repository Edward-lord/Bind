import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/api";
import { supabaseCompetitorStore } from "@/lib/crm-store";
import { CompetitorInput, deleteCompetitor, updateCompetitor } from "@/lib/competitors";
import { competitorErrors } from "../errors";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PATCH = handle(competitorErrors(async (req: Request, ctx: Ctx) => {
  const admin = await requirePermission("manage_competitors");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return Response.json({ error: "Identifiant invalide." }, { status: 400 });
  const c = await updateCompetitor(supabaseCompetitorStore(), id, CompetitorInput.parse(await readJson(req, 20_000)));
  await db().from("audit_log").insert({ actor_id: admin.id, event: "competitor.updated", entity_type: "competitor", entity_id: c.id, details: { name: c.name } });
  return ok(c);
}));

export const DELETE = handle(competitorErrors(async (_req: Request, ctx: Ctx) => {
  const admin = await requirePermission("manage_competitors");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return Response.json({ error: "Identifiant invalide." }, { status: 400 });
  const c = await deleteCompetitor(supabaseCompetitorStore(), id);
  await db().from("audit_log").insert({ actor_id: admin.id, event: "competitor.deleted", entity_type: "competitor", details: { name: c.name } });
  return ok({ deleted: true });
}));

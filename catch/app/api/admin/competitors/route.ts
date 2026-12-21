import { requirePermission, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/api";
import { supabaseCompetitorStore } from "@/lib/crm-store";
import { CompetitorInput, createCompetitor } from "@/lib/competitors";
import { competitorErrors } from "./errors";

// Lecture : tout utilisateur actif. Écriture : administrateur.
export const GET = handle(async () => {
  await requireUser();
  return ok({ competitors: await supabaseCompetitorStore().list() });
});

export const POST = handle(competitorErrors(async (req: Request) => {
  const admin = await requirePermission("manage_competitors");
  const c = await createCompetitor(supabaseCompetitorStore(), CompetitorInput.parse(await readJson(req, 20_000)));
  await db().from("audit_log").insert({ actor_id: admin.id, event: "competitor.created", entity_type: "competitor", entity_id: c.id, details: { name: c.name } });
  return ok(c, { status: 201 });
}));

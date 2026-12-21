import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/api";

const UUID = z.string().uuid();
const Body = z
  .object({
    competitor_id: UUID.optional(),
    company_id: UUID.optional(),
    max_pages: z.number().int().min(1).max(500).optional(),
    max_cost_eur: z.number().min(0.1).max(100).optional(),
  })
  .refine((b) => !!b.competitor_id !== !!b.company_id, "Indiquez un concurrent OU une entreprise.");

// Historique récent des collectes.
export const GET = handle(async () => {
  await requirePermission("launch_collect");
  const rows = must(
    await db().from("jobs").select("id, created_at, kind, status, step, pages_count, cost_eur, max_pages, max_cost_eur, competitor_id, company_id, errors").order("created_at", { ascending: false }).limit(30),
    "les collectes",
  );
  const competitors = must(await db().from("competitors").select("id, name").order("name"), "les concurrents");
  return ok({ jobs: rows, competitors });
});

// Crée une collecte (aucun appel externe ici : la collecte avance par tranches via /[id]/run).
export const POST = handle(async (req: Request) => {
  const user = await requirePermission("launch_collect");
  const b = Body.parse(await readJson(req, 5_000));
  const row = must(
    await db()
      .from("jobs")
      .insert({ kind: b.competitor_id ? "competitor" : "company", competitor_id: b.competitor_id ?? null, company_id: b.company_id ?? null, requested_by: user.id, ...(b.max_pages ? { max_pages: b.max_pages } : {}), ...(b.max_cost_eur ? { max_cost_eur: b.max_cost_eur } : {}) })
      .select("id")
      .single<{ id: string }>(),
    "les collectes",
  );
  await db().from("audit_log").insert({ actor_id: user.id, event: "collect.created", entity_type: "job", entity_id: row.id, details: { competitor_id: b.competitor_id ?? null, company_id: b.company_id ?? null } });
  return ok({ id: row.id }, { status: 201 });
});

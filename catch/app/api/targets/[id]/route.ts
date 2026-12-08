import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { targetEvidence, notesFor } from "@/lib/targets-db";
import { orderedRoles } from "@/lib/roles";
import { matchSegments } from "@/lib/segments";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const t = must(await db().from("targets").select("*").eq("id", id).maybeSingle(), "cibles") as Record<string, unknown> | null;
  if (!t) return fail(404, "Entreprise introuvable.");
  const company = String(t.company);
  const [evidence, notes] = await Promise.all([targetEvidence(t.norms as string[]), notesFor(company)]);
  const contacts = t.cat_account ? must(await db().from("cat_contacts").select("name,title,department,email,mobile").eq("account_name", t.cat_account as string).limit(30), "contacts") : [];
  const job = must(await db().from("ai_jobs").select("id,status,error").eq("kind", "evaluer_entreprise").contains("input", { meta: { target_id: id } }).order("created_at", { ascending: false }).limit(1), "la file") as { id: string; status: string; error: string | null }[];
  return ok({
    target: t,
    evidence,
    notes,
    contacts,
    roles: orderedRoles(company, (t.roles as string[]) ?? []),
    segments: matchSegments(company).slice(0, 3).map((m) => ({ segment: m.segment.label, segmentEn: m.segment.labelEn, type: m.type, name: m.name, kind: m.kind })),
    job: job[0] ?? null,
  });
});

const PIPELINE = ["a_qualifier", "a_contacter", "contacte", "rdv", "rejete"];

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const { pipeline_status } = await readJson<{ pipeline_status?: string }>(req, 2_000);
  if (!pipeline_status || !PIPELINE.includes(pipeline_status)) return fail(400, "Statut de suivi invalide.");
  must(await db().from("targets").update({ pipeline_status, updated_at: new Date().toISOString() }).eq("id", id), "cibles");
  return ok({ ok: true });
});

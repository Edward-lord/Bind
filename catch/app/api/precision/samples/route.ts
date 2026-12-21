import { requireUser, requirePermission } from "@/lib/auth";
import { can } from "@/lib/access";
import { fail, handle, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { createSample, PrecisionError, SampleInput } from "@/lib/precision";
import { listSamples, supabasePrecisionStore } from "@/lib/precision-store";

// Synthèse du critère : visible par ceux qui jugent, l'administrateur et la direction.
export const GET = handle(async () => {
  const user = await requireUser();
  if (!can(user.role, "judge_sample") && !can(user.role, "read_audit")) return fail(403, "Accès refusé.");
  return ok(await listSamples());
});

// Tirage d'un nouvel échantillon (administrateur).
export const POST = handle(async (req: Request) => {
  const admin = await requirePermission("measure_precision");
  const { size } = SampleInput.parse(await readJson(req, 2_000));
  try {
    const s = await createSample(supabasePrecisionStore(), admin.id, size);
    await db().from("audit_log").insert({ actor_id: admin.id, event: "precision.sample_created", entity_type: "precision_sample", entity_id: s.id, details: { size: s.size, seed: s.seed } });
    return ok(s, { status: 201 });
  } catch (e) {
    if (e instanceof PrecisionError) return fail(e.status, e.message);
    throw e;
  }
});

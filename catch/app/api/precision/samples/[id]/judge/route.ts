import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { fail, handle, ok, readJson } from "@/lib/api";
import { JudgeInput, judgeLink, PrecisionError } from "@/lib/precision";
import { supabasePrecisionStore } from "@/lib/precision-store";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const user = await requirePermission("judge_sample");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const input = JudgeInput.parse(await readJson(req, 5_000));
  try {
    await judgeLink(supabasePrecisionStore(), id, user.id, input);
    await db().from("audit_log").insert({ actor_id: user.id, event: "precision.judged", entity_type: "relationship", entity_id: input.relationship_id, details: { sample_id: id, verdict: input.verdict } });
    return ok({ saved: true });
  } catch (e) {
    if (e instanceof PrecisionError) return fail(e.status, e.message);
    throw e;
  }
});

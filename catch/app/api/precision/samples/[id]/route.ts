import { requirePermission } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/api";
import { sampleItems } from "@/lib/precision-store";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  await requirePermission("judge_sample");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  return ok({ items: await sampleItems(id) });
});

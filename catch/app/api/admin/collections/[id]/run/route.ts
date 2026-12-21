import { requirePermission } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/api";
import { JobNotClaimable } from "@/lib/collection";
import { runCollectionSlice } from "@/lib/collection-run";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Exécute UNE tranche de la collecte ; l'écran rappelle cette route tant que le statut est « partial » sans arrêt par plafond.
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  await requirePermission("launch_collect");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  try {
    return ok(await runCollectionSlice(id));
  } catch (e) {
    if (e instanceof JobNotClaimable) return fail(409, e.message);
    throw e;
  }
});

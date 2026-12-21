import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { ActionError, ActionPatch, updateAction } from "@/lib/actions";
import { supabaseActionStore } from "@/lib/actions-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Changer le statut, le suivi ou l'échéance d'une action (responsable ou administrateur).
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("manage_actions");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const patch = ActionPatch.parse(await readJson(req, 10_000));
  try {
    return ok(await updateAction(supabaseActionStore(), user, id, patch));
  } catch (e) {
    if (e instanceof ActionError) return fail(e.status, e.message);
    throw e;
  }
});

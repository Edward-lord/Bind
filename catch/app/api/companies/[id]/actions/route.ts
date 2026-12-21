import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { ActionError, ActionInput, createAction } from "@/lib/actions";
import { supabaseActionStore } from "@/lib/actions-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Créer une action depuis la fiche (administrateur et commercial).
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("manage_actions");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const input = ActionInput.parse(await readJson(req, 10_000));
  try {
    return ok(await createAction(supabaseActionStore(), user, id, input), { status: 201 });
  } catch (e) {
    if (e instanceof ActionError) return fail(e.status, e.message);
    throw e;
  }
});

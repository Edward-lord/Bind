import { requirePermission } from "@/lib/auth";
import { handle, ok } from "@/lib/api";
import { myActions } from "@/lib/actions";
import { supabaseActionStore } from "@/lib/actions-store";

// Mes actions : celles dont l'utilisateur est le responsable.
export const GET = handle(async () => {
  const user = await requirePermission("manage_actions");
  return ok({ actions: await myActions(supabaseActionStore(), user.id) });
});

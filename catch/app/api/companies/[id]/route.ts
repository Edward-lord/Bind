import { requireUser } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/api";
import { loadSheet } from "@/lib/company-sheet-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Fiche entreprise : lecture ouverte à tout utilisateur actif (comme la RLS), sans aucune écriture.
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const sheet = await loadSheet(id);
  return sheet ? ok(sheet) : fail(404, "Entreprise introuvable.");
});

import { requirePermission } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/api";
import { db, must } from "@/lib/db";
import { contactsProvider } from "@/lib/contacts-provider";
import { findContacts } from "@/lib/contacts-find";
import { supabaseContactsStore } from "@/lib/contacts-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cherche des décideurs auprès du fournisseur de contacts (administrateur, marketing et commercial).
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("search_client");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const provider = contactsProvider();
  if (!provider) return fail(503, "Aucun fournisseur de contacts n'est encore configuré : la recherche automatique n'est pas disponible. Utilisez les recherches LinkedIn à faire à la main.");
  const company = must(await db().from("companies").select("name, siren, website").eq("id", id).maybeSingle<{ name: string; siren: string | null; website: string | null }>(), "les entreprises");
  if (!company) return fail(404, "Entreprise introuvable.");
  return ok(await findContacts({ provider, store: supabaseContactsStore() }, user.id, id, company));
});

import { requirePermission } from "@/lib/auth";
import { handle, ok, readJson } from "@/lib/api";
import { NewCompany, createCompany } from "@/lib/client-search";
import { supabaseCompanyCreateStore } from "@/lib/client-search-store";

// Crée une entreprise introuvable à partir de son SIREN ou de son site.
export const POST = handle(async (req: Request) => {
  const user = await requirePermission("search_client");
  const input = NewCompany.parse(await readJson(req, 5_000));
  const r = await createCompany(supabaseCompanyCreateStore(), user.id, input);
  return ok(r, { status: r.existing ? 200 : 201 });
});

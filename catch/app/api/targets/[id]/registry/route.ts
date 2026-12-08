import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { mapRegistry, searchRegistry, RegistryUnavailable, type Registry } from "@/lib/registry";
import { bestMatch } from "@/lib/normalize";

export const maxDuration = 30;

/** Enregistre la fiche registre d'une entreprise (fournie par le navigateur, ou recherchée côté serveur en secours). */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await ctx.params;
  const body = await readJson<{ raw?: unknown; none?: boolean }>(req, 200_000);
  const t = must(await db().from("targets").select("company").eq("id", id).maybeSingle(), "cibles") as { company: string } | null;
  if (!t) return fail(404, "Entreprise introuvable.");
  let reg: Registry | null = null;
  if (body.none) reg = null;
  else if (body.raw) reg = mapRegistry(body.raw);
  else {
    try {
      const results = await searchRegistry(t.company, 5);
      reg = bestMatch(t.company, results, (r) => r.name)?.item ?? results[0] ?? null;
    } catch (e) {
      if (e instanceof RegistryUnavailable) return fail(503, e.message);
      throw e;
    }
  }
  must(await db().from("targets").update({ registry: reg ?? { not_found: true }, updated_at: new Date().toISOString() }).eq("id", id), "cibles");
  return ok({ registry: reg });
});

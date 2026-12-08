import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { buildProfile } from "@/lib/profile";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

/** Fiche entreprise (hors registre, interrogé directement par le navigateur). */
export const GET = handle(async (req: Request) => {
  await requireUser();
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return fail(400, "Indiquez le nom d'une entreprise.");
  return ok(await buildProfile(q));
});

import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { ReviewError, ReviewInput, reviewLink } from "@/lib/review";
import { supabaseReviewStore } from "@/lib/review-store";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Valider, corriger ou écarter un lien (administrateur et commercial).
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const user = await requirePermission("review_link");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const input = ReviewInput.parse(await readJson(req, 10_000));
  try {
    return ok(await reviewLink(supabaseReviewStore(), id, user.id, input));
  } catch (e) {
    if (e instanceof ReviewError) return fail(e.status, e.message);
    throw e;
  }
});

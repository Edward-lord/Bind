import { requirePermission } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/api";
import { listLinks } from "@/lib/links-query";

// Liens à valider (?review=pending|approved|rejected), triés du plus solide au plus fragile.
export const GET = handle(async (req: Request) => {
  await requirePermission("review_link");
  const review = new URL(req.url).searchParams.get("review") ?? "pending";
  if (review !== "pending" && review !== "approved" && review !== "rejected") return fail(400, "Filtre invalide.");
  return ok(await listLinks(review));
});

// Implémentation Supabase de ReviewStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { LinkForReview, ReviewStore } from "./review";

export function supabaseReviewStore(): ReviewStore {
  return {
    async get(id): Promise<LinkForReview | null> {
      const r = must(await db().from("relationships").select("id, review, correction").eq("id", id).maybeSingle<{ id: string; review: LinkForReview["review"]; correction: string | null }>(), "les liens");
      if (!r) return null;
      const { count, error } = await db().from("evidences").select("id", { count: "exact", head: true }).eq("relationship_id", id).eq("quote_verified", true);
      if (error) throw new Error(`Erreur d'accès aux indices : ${error.message}`);
      return { ...r, verifiedEvidences: count ?? 0 };
    },
    async decide(id, expected, p) {
      const rows = must(
        await db().from("relationships").update({ review: p.review, correction: p.correction, reviewed_by: p.reviewedBy, reviewed_at: p.reviewedAt, updated_at: p.reviewedAt }).eq("id", id).eq("review", expected).select("id").returns<{ id: string }[]>(),
        "les liens",
      );
      return rows.length === 1;
    },
    async audit(e) {
      await db().from("audit_log").insert({ actor_id: e.actorId, event: e.event, entity_type: "relationship", entity_id: e.linkId, details: e.details });
    },
  };
}

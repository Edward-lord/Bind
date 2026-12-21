// Validation humaine d'un lien client ↔ concurrent (P3-6, F5). Un humain valide avant tout usage commercial (règle n° 5).
//  - valider : le lien est utilisable ; corriger : valider avec une correction écrite ; écarter : lien exclu, après confirmation ;
//  - l'auteur et la date sont enregistrés (contrainte relationships_review_trace) et chaque décision est journalisée ;
//  - on ne peut valider un lien qu'appuyé par au moins un indice dont la citation a été vérifiée mot pour mot ;
//  - la décision est prise sur l'état que le relecteur a vu (verrou optimiste) : jamais d'écrasement silencieux.
// Une nouvelle collecte ne touche jamais à ces champs (lib/collection.ts) : un lien écarté reste écarté.
import { z } from "zod";

export type ReviewStatus = "pending" | "approved" | "rejected";
export type LinkForReview = { id: string; review: ReviewStatus; correction: string | null; verifiedEvidences: number };

export const ReviewInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), expected: z.enum(["pending", "approved", "rejected"]) }),
  z.object({ action: z.literal("correct"), expected: z.enum(["pending", "approved", "rejected"]), correction: z.string().trim().min(3, "Précisez la correction.").max(1000) }),
  z.object({ action: z.literal("reject"), expected: z.enum(["pending", "approved", "rejected"]), confirm: z.boolean().optional(), reason: z.string().trim().max(1000).optional() }),
]);
export type ReviewInput = z.infer<typeof ReviewInput>;

export class ReviewError extends Error {
  constructor(public status: 404 | 409 | 422, message: string) { super(message); }
}

export interface ReviewStore {
  get(linkId: string): Promise<LinkForReview | null>;
  /** Met à jour SEULEMENT si review vaut encore `expected` ; renvoie false sinon. */
  decide(linkId: string, expected: ReviewStatus, patch: { review: ReviewStatus; correction: string | null; reviewedBy: string; reviewedAt: string }): Promise<boolean>;
  audit(entry: { actorId: string; linkId: string; event: string; details: Record<string, unknown> }): Promise<void>;
}

export type ReviewOutcome = { review: ReviewStatus; correction: string | null; reviewedBy: string; reviewedAt: string };

export async function reviewLink(store: ReviewStore, linkId: string, reviewerId: string, input: ReviewInput, now: Date = new Date()): Promise<ReviewOutcome> {
  const link = await store.get(linkId);
  if (!link) throw new ReviewError(404, "Lien introuvable.");
  if (link.review !== input.expected) throw new ReviewError(409, "Ce lien a été modifié entre-temps : rechargez la page avant de décider.");

  let patch: ReviewOutcome;
  if (input.action === "reject") {
    if (input.confirm !== true) throw new ReviewError(422, "Écarter un lien demande une confirmation.");
    patch = { review: "rejected", correction: input.reason?.trim() || null, reviewedBy: reviewerId, reviewedAt: now.toISOString() };
  } else {
    if (link.verifiedEvidences < 1) throw new ReviewError(422, "Aucune citation vérifiée mot pour mot n'appuie ce lien : il ne peut pas être validé.");
    patch = { review: "approved", correction: input.action === "correct" ? input.correction : link.correction, reviewedBy: reviewerId, reviewedAt: now.toISOString() };
  }
  if (!(await store.decide(linkId, link.review, patch))) throw new ReviewError(409, "Ce lien a été modifié entre-temps : rechargez la page avant de décider.");
  await store.audit({ actorId: reviewerId, linkId, event: `link.${input.action === "approve" ? "approved" : input.action === "correct" ? "corrected" : "rejected"}`, details: { from: link.review, to: patch.review, correction: patch.correction } });
  return patch;
}

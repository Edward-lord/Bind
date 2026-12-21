// Informations internes (P4-2, F7). Une note vérifiée par une personne prime sur les sources publiques : rattachée au lien
// d'un concurrent, elle confirme ce lien (règle de preuve P3-1). Le statut est recalculé par le serveur, jamais saisi.
import { z } from "zod";
import { computeProof, type ProofStatus } from "./proof";
import { toClue } from "./collection";
import type { StoredEvidence } from "./collection";

export class NoteError extends Error {
  constructor(public status: 403 | 404 | 422, message: string) { super(message); }
}

export const NoteInput = z.object({
  body: z.string().trim().min(3, "La note doit comporter au moins 3 caractères.").max(2000, "La note est limitée à 2 000 caractères."),
  /** « Je certifie cette information » : engage la personne qui l'écrit. */
  verified: z.boolean().default(false),
  /** Concurrent concerné : la note appuie alors le lien client ↔ concurrent (seulement si elle est vérifiée). */
  competitorId: z.string().uuid().optional(),
});
export type NoteInput = z.infer<typeof NoteInput>;

export interface NoteStore {
  company(id: string): Promise<{ id: string } | null>;
  competitor(id: string): Promise<{ id: string } | null>;
  insertNote(n: { companyId: string; body: string; authorId: string; verified: boolean }): Promise<string>;
  note(id: string): Promise<{ id: string; companyId: string; authorId: string; body: string; verified: boolean } | null>;
  setVerified(id: string, verified: boolean): Promise<void>;
  relationship(companyId: string, competitorId: string): Promise<{ id: string; review: "pending" | "approved" | "rejected" } | null>;
  upsertRelationship(companyId: string, competitorId: string, proof: ProofStatus): Promise<string>;
  addNoteEvidence(e: { relationshipId: string; noteId: string; quote: string; reasoning: string }): Promise<void>;
  /** Liens appuyés par cette note. */
  linksOfNote(noteId: string): Promise<string[]>;
  setNoteEvidenceVerified(noteId: string, verified: boolean): Promise<void>;
  evidences(relationshipId: string): Promise<StoredEvidence[]>;
  setProof(relationshipId: string, proof: ProofStatus): Promise<void>;
  audit(e: { actorId: string; event: string; entityId: string; details: Record<string, unknown> }): Promise<void>;
}

async function recompute(store: NoteStore, relationshipId: string, now: Date): Promise<ProofStatus> {
  const result = computeProof((await store.evidences(relationshipId)).map(toClue), now);
  // Plus aucun indice vérifié : le lien retombe au plus bas (et ne peut plus être validé, voir review.ts) ; jamais « confirmé » sans preuve.
  const status: ProofStatus = result?.status ?? "weak";
  await store.setProof(relationshipId, status);
  return status;
}

export type AddNoteResult = { id: string; verified: boolean; linked: { relationshipId: string; proof: ProofStatus } | null; notLinkedReason: string | null };

export async function addNote(store: NoteStore, actorId: string, companyId: string, input: NoteInput, now: Date = new Date()): Promise<AddNoteResult> {
  if (!(await store.company(companyId))) throw new NoteError(404, "Entreprise introuvable.");
  if (input.competitorId && !(await store.competitor(input.competitorId))) throw new NoteError(404, "Concurrent introuvable.");
  if (input.competitorId && !input.verified) throw new NoteError(422, "Pour appuyer un lien avec un concurrent, l'information doit être certifiée par vous.");
  const id = await store.insertNote({ companyId, body: input.body, authorId: actorId, verified: input.verified });
  await store.audit({ actorId, event: "note.created", entityId: id, details: { companyId, verified: input.verified, competitorId: input.competitorId ?? null } });
  if (!input.competitorId) return { id, verified: input.verified, linked: null, notLinkedReason: null };

  const existing = await store.relationship(companyId, input.competitorId);
  if (existing?.review === "rejected") {
    return { id, verified: true, linked: null, notLinkedReason: "Ce lien a été écarté : la note est enregistrée, mais ne le rétablit pas. Rouvrez le lien depuis l'écran de validation." };
  }
  // Le lien est créé « à valider » s'il n'existait pas ; sa validation reste une décision humaine distincte.
  const relationshipId = existing?.id ?? (await store.upsertRelationship(companyId, input.competitorId, "confirmed"));
  await store.addNoteEvidence({ relationshipId, noteId: id, quote: input.body, reasoning: "Information interne certifiée par la personne qui l'a saisie." });
  const proof = await recompute(store, relationshipId, now);
  return { id, verified: true, linked: { relationshipId, proof }, notLinkedReason: null };
}

/** Certifier ou retirer la certification d'une note : son auteur ou un administrateur. Les liens qu'elle appuie sont recalculés. */
export async function setNoteVerified(store: NoteStore, actor: { id: string; role?: string }, noteId: string, verified: boolean, now: Date = new Date()) {
  const n = await store.note(noteId);
  if (!n) throw new NoteError(404, "Note introuvable.");
  if (n.authorId !== actor.id && actor.role !== "admin") throw new NoteError(403, "Seul l'auteur de la note ou un administrateur peut changer sa certification.");
  if (n.verified === verified) return { id: noteId, verified, proofs: [] as { relationshipId: string; proof: ProofStatus }[] };
  await store.setVerified(noteId, verified);
  await store.setNoteEvidenceVerified(noteId, verified);
  const proofs: { relationshipId: string; proof: ProofStatus }[] = [];
  for (const relationshipId of await store.linksOfNote(noteId)) proofs.push({ relationshipId, proof: await recompute(store, relationshipId, now) });
  await store.audit({ actorId: actor.id, event: verified ? "note.verified" : "note.unverified", entityId: noteId, details: { companyId: n.companyId } });
  return { id: noteId, verified, proofs };
}

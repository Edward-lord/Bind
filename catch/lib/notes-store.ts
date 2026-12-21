// Implémentation Supabase de NoteStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { NoteStore } from "./notes";
import { supabaseCollectionStore } from "./collection-store";

export function supabaseNoteStore(): NoteStore {
  const col = supabaseCollectionStore();
  const exists = async (table: string, id: string) => must(await db().from(table).select("id").eq("id", id).maybeSingle<{ id: string }>(), table);
  return {
    company: (id) => exists("companies", id),
    competitor: (id) => exists("competitors", id),
    async insertNote(n) {
      return must(await db().from("internal_notes").insert({ company_id: n.companyId, body: n.body, author_id: n.authorId, verified: n.verified }).select("id").single<{ id: string }>(), "les notes").id;
    },
    async note(id) {
      const r = must(await db().from("internal_notes").select("id, company_id, author_id, body, verified").eq("id", id).maybeSingle<{ id: string; company_id: string; author_id: string; body: string; verified: boolean }>(), "les notes");
      return r ? { id: r.id, companyId: r.company_id, authorId: r.author_id, body: r.body, verified: r.verified } : null;
    },
    async setVerified(id, verified) {
      must(await db().from("internal_notes").update({ verified, updated_at: new Date().toISOString() }).eq("id", id).select("id"), "les notes");
    },
    relationship: (c, k) => col.relationship(c, k),
    upsertRelationship: (c, k, p) => col.upsertRelationship(c, k, p),
    async addNoteEvidence(e) {
      const res = await db().from("evidences").insert({ relationship_id: e.relationshipId, internal_note_id: e.noteId, quote: e.quote, reasoning: e.reasoning, quote_verified: true, strength: "explicit", polarity: "supports" });
      if (res.error && res.error.code !== "23505") throw new Error(`Erreur d'accès aux indices : ${res.error.message}`);
    },
    async linksOfNote(noteId) {
      return must(await db().from("evidences").select("relationship_id").eq("internal_note_id", noteId).returns<{ relationship_id: string }[]>(), "les indices").map((r) => r.relationship_id);
    },
    async setNoteEvidenceVerified(noteId, verified) {
      must(await db().from("evidences").update({ quote_verified: verified }).eq("internal_note_id", noteId).select("id"), "les indices");
    },
    evidences: (id) => col.evidences(id),
    async setProof(id, proof) {
      must(await db().from("relationships").update({ proof, updated_at: new Date().toISOString() }).eq("id", id).select("id"), "les liens");
    },
    async audit(e) {
      await db().from("audit_log").insert({ actor_id: e.actorId, event: e.event, entity_type: "internal_note", entity_id: e.entityId, details: e.details });
    },
  };
}

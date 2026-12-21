import { describe, expect, it } from "vitest";
import { NoteError, NoteInput, addNote, setNoteVerified, type NoteStore } from "../lib/notes";
import type { StoredEvidence } from "../lib/collection";
import type { ProofStatus } from "../lib/proof";

type Rel = { id: string; review: "pending" | "approved" | "rejected"; proof: ProofStatus };
function memory(opts: { rel?: Rel; docEvidence?: boolean } = {}) {
  const notes = new Map<string, { id: string; companyId: string; authorId: string; body: string; verified: boolean }>();
  const rels = new Map<string, Rel>(opts.rel ? [["k", opts.rel]] : []);
  const evid: { rel: string; note: string }[] = [];
  const noteEvVerified = new Map<string, boolean>();
  const audits: string[] = [];
  let n = 0;
  const s: NoteStore = {
    async company(id) { return id === "c1" ? { id } : null; },
    async competitor(id) { return id === "k1" ? { id } : null; },
    async insertNote(x) { const id = `n${++n}`; notes.set(id, { id, companyId: x.companyId, authorId: x.authorId, body: x.body, verified: x.verified }); return id; },
    async note(id) { return notes.get(id) ?? null; },
    async setVerified(id, v) { notes.get(id)!.verified = v; },
    async relationship() { const r = rels.get("k"); return r ? { id: r.id, review: r.review } : null; },
    async upsertRelationship(_c, _k, proof) { const r = rels.get("k") ?? { id: "r1", review: "pending" as const, proof }; rels.set("k", r); return r.id; },
    async addNoteEvidence(e) { evid.push({ rel: e.relationshipId, note: e.noteId }); noteEvVerified.set(e.noteId, true); },
    async linksOfNote(id) { return evid.filter((e) => e.note === id).map((e) => e.rel); },
    async setNoteEvidenceVerified(id, v) { noteEvVerified.set(id, v); },
    async evidences(): Promise<StoredEvidence[]> {
      const out: StoredEvidence[] = evid.map((e) => ({ strength: "explicit", polarity: "supports", quoteVerified: noteEvVerified.get(e.note) ?? false, document: null, note: { id: e.note, verified: notes.get(e.note)!.verified } }));
      if (opts.docEvidence) out.push({ strength: "indirect", polarity: "supports", quoteVerified: true, document: { url: "https://exemple.test/x", publishedAt: "2020-01-01" }, note: null });
      return out;
    },
    async setProof(_id, proof) { rels.get("k")!.proof = proof; },
    async audit(e) { audits.push(e.event); },
  };
  return { s, notes, rels, audits };
}
const input = (o: Record<string, unknown>) => NoteInput.parse({ body: "Contrat vu en rendez-vous.", ...o });

describe("informations internes", () => {
  it("enregistre une note simple sans toucher aux liens", async () => {
    const m = memory();
    const r = await addNote(m.s, "u1", "c1", input({}));
    expect(r.linked).toBeNull();
    expect(m.rels.size).toBe(0);
    expect(m.audits).toEqual(["note.created"]);
  });
  it("refuse une note trop courte ou trop longue", () => {
    expect(() => NoteInput.parse({ body: " a " })).toThrow();
    expect(() => NoteInput.parse({ body: "x".repeat(2001) })).toThrow();
  });
  it("une note certifiée rattachée à un concurrent confirme le lien, qui reste à valider", async () => {
    const m = memory();
    const r = await addNote(m.s, "u1", "c1", { ...input({ verified: true }), competitorId: "k1" });
    expect(r.linked).toMatchObject({ proof: "confirmed" });
    expect(m.rels.get("k")).toMatchObject({ proof: "confirmed", review: "pending" });
  });
  it("une note non certifiée ne peut pas appuyer un lien", async () => {
    const m = memory();
    await expect(addNote(m.s, "u1", "c1", { ...input({}), competitorId: "k1" })).rejects.toMatchObject({ status: 422 });
    expect(m.notes.size).toBe(0);
  });
  it("ne rétablit jamais un lien écarté", async () => {
    const m = memory({ rel: { id: "r1", review: "rejected", proof: "weak" } });
    const r = await addNote(m.s, "u1", "c1", { ...input({ verified: true }), competitorId: "k1" });
    expect(r.linked).toBeNull();
    expect(r.notLinkedReason).toMatch(/écarté/);
    expect(m.rels.get("k")).toMatchObject({ review: "rejected", proof: "weak" });
  });
  it("retirer la certification fait retomber le lien, jamais « confirmé » sans preuve", async () => {
    const m = memory();
    const r = await addNote(m.s, "u1", "c1", { ...input({ verified: true }), competitorId: "k1" });
    const out = await setNoteVerified(m.s, { id: "u1", role: "commercial" }, r.id, false);
    expect(out.proofs).toEqual([{ relationshipId: "r1", proof: "weak" }]);
    expect(m.rels.get("k")!.proof).toBe("weak");
    expect(m.audits).toContain("note.unverified");
  });
  it("seul l'auteur ou un administrateur change la certification", async () => {
    const m = memory();
    const r = await addNote(m.s, "u1", "c1", input({}));
    await expect(setNoteVerified(m.s, { id: "u2", role: "commercial" }, r.id, true)).rejects.toMatchObject({ status: 403 });
    await expect(setNoteVerified(m.s, { id: "u2", role: "admin" }, r.id, true)).resolves.toMatchObject({ verified: true });
    await expect(setNoteVerified(m.s, { id: "u1", role: "commercial" }, "inconnue", true)).rejects.toBeInstanceOf(NoteError);
  });
});

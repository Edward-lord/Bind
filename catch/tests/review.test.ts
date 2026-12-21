import { describe, expect, it } from "vitest";
import { ReviewError, ReviewInput, reviewLink, type LinkForReview, type ReviewStore } from "../lib/review";

const NOW = new Date("2026-12-21T10:00:00Z");
function store(link: Partial<LinkForReview> | null = {}) {
  const row = link === null ? null : { id: "l1", review: "pending" as const, correction: null, verifiedEvidences: 1, ...link };
  const audits: { event: string; details: Record<string, unknown> }[] = [];
  const s: ReviewStore = {
    async get() { return row ? { ...row } : null; },
    async decide(_id, expected, p) {
      if (!row || row.review !== expected) return false;
      row.review = p.review; row.correction = p.correction; (row as Record<string, unknown>).by = p.reviewedBy; (row as Record<string, unknown>).at = p.reviewedAt;
      return true;
    },
    async audit(e) { audits.push({ event: e.event, details: e.details }); },
  };
  return { s, row, audits };
}
const run = (s: ReviewStore, input: unknown) => reviewLink(s, "l1", "u1", ReviewInput.parse(input), NOW);

describe("validation des liens", () => {
  it("valide en enregistrant l'auteur et la date, et journalise", async () => {
    const { s, row, audits } = store();
    const r = await run(s, { action: "approve", expected: "pending" });
    expect(r).toMatchObject({ review: "approved", reviewedBy: "u1", reviewedAt: NOW.toISOString() });
    expect(row).toMatchObject({ review: "approved", by: "u1", at: NOW.toISOString() });
    expect(audits).toEqual([{ event: "link.approved", details: { from: "pending", to: "approved", correction: null } }]);
  });
  it("corrige : validation avec correction écrite obligatoire", async () => {
    expect(() => ReviewInput.parse({ action: "correct", expected: "pending", correction: " " })).toThrow();
    const { s, row } = store();
    await run(s, { action: "correct", expected: "pending", correction: "Seul le site de Lyon est concerné." });
    expect(row).toMatchObject({ review: "approved", correction: "Seul le site de Lyon est concerné." });
  });
  it("écarte seulement après confirmation", async () => {
    const { s, row } = store();
    await expect(run(s, { action: "reject", expected: "pending" })).rejects.toMatchObject({ status: 422 });
    await expect(run(s, { action: "reject", expected: "pending", confirm: false })).rejects.toThrow(ReviewError);
    expect(row?.review).toBe("pending");
    await run(s, { action: "reject", expected: "pending", confirm: true, reason: "Contrat résilié." });
    expect(row).toMatchObject({ review: "rejected", correction: "Contrat résilié." });
  });
  it("refuse de valider un lien sans citation vérifiée, mais autorise de l'écarter", async () => {
    const { s, row } = store({ verifiedEvidences: 0 });
    await expect(run(s, { action: "approve", expected: "pending" })).rejects.toMatchObject({ status: 422 });
    await expect(run(s, { action: "correct", expected: "pending", correction: "Précision utile." })).rejects.toMatchObject({ status: 422 });
    expect(row?.review).toBe("pending");
    await run(s, { action: "reject", expected: "pending", confirm: true });
    expect(row?.review).toBe("rejected");
  });
  it("refuse une décision prise sur un état périmé (verrou optimiste)", async () => {
    const { s, row } = store({ review: "rejected" });
    await expect(run(s, { action: "approve", expected: "pending" })).rejects.toMatchObject({ status: 409 });
    expect(row?.review).toBe("rejected");
    // course : l'état change entre la lecture et l'écriture
    const racy: ReviewStore = { ...s, async decide() { return false; } };
    await expect(run(racy, { action: "approve", expected: "rejected" })).rejects.toMatchObject({ status: 409 });
  });
  it("un lien décidé peut être rouvert explicitement, avec trace de l'état précédent", async () => {
    const { s, audits } = store({ review: "rejected" });
    await run(s, { action: "approve", expected: "rejected" });
    expect(audits[0].details).toMatchObject({ from: "rejected", to: "approved" });
  });
  it("lien introuvable, action inconnue", async () => {
    await expect(run(store(null).s, { action: "approve", expected: "pending" })).rejects.toMatchObject({ status: 404 });
    expect(() => ReviewInput.parse({ action: "supprimer", expected: "pending" })).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { buildSheet, type SheetRaw } from "../lib/company-sheet";

const base = (over: Partial<SheetRaw> = {}): SheetRaw => ({
  company: { id: "c1", name: "Transports Exemple SA", siren: "123456789", website: "https://www.exemple.test", sector: "Transport", is_target: true, excluded_reason: null },
  classification: "pas_encore_chez_nous", account: null, fieldSources: [], links: [], insights: [], contacts: [], suppressions: [], notes: [], actions: [], sites: [], ...over,
});
const ev = (id: string) => ({ id, quote: "citation", reasoning: "r", quote_verified: true, polarity: "supports" as const, url: "https://exemple.test/p", date: "2026-06-01" });

describe("fiche entreprise", () => {
  it("laisse vide un champ introuvable, sans rien reprendre du CRM", () => {
    const s = buildSheet(base({ company: { ...base().company, siren: null, website: null }, account: { name: "Transports Exemple SA", siren: "987654321", industry: null, account_type: "Customer" } }));
    const siren = s.fields.find((f) => f.key === "siren")!;
    expect(siren.value).toBeNull();
    expect(siren.crm).toBe("987654321");
    expect(siren.gap).toBe(false);
    expect(s.fields.find((f) => f.key === "website")!.value).toBeNull();
  });
  it("propose l'écart avec le CRM à côté, sans écraser", () => {
    const s = buildSheet(base({ account: { name: "TRANSPORTS EXEMPLE sa", siren: "123 456 789", industry: "Logistique", account_type: null } }));
    const f = Object.fromEntries(s.fields.map((x) => [x.key, x]));
    expect(f.siren.gap).toBe(false);
    expect(f.name.gap).toBe(false);
    expect(f.sector).toMatchObject({ value: "Transport", crm: "Logistique", gap: true });
  });
  it("rattache la source la plus récente d'une valeur", () => {
    const s = buildSheet(base({ fieldSources: [
      { field_name: "sector", value: "Transport", url: "https://a.test", date: "2025-01-01" },
      { field_name: "sector", value: "Transport", url: "https://b.test", date: "2026-03-01" },
      { field_name: "sector", value: "Autre", url: "https://c.test", date: "2026-09-01" },
    ] }));
    expect(s.fields.find((f) => f.key === "sector")!.source).toEqual({ url: "https://b.test", date: "2026-03-01" });
  });
  it("écarte les liens rejetés et n'autorise que les liens validés", () => {
    const s = buildSheet(base({ links: [
      { id: "l1", competitor: "A", proof: "confirmed", review: "pending", correction: null, evidences: [ev("e1")] },
      { id: "l2", competitor: "B", proof: "weak", review: "approved", correction: "Site de Lyon", evidences: [ev("e2")] },
      { id: "l3", competitor: "C", proof: "confirmed", review: "rejected", correction: null, evidences: [] },
    ] }));
    expect(s.links.map((l) => l.id)).toEqual(["l2", "l1"]);
    expect(s.links.map((l) => l.usable)).toEqual([true, false]);
  });
  it("retire les personnes refusant la prospection, quelle que soit la casse", () => {
    const c = (id: string, email: string | null) => ({ id, first_name: "A", last_name: id, job_title: null, email, phone: null, source_kind: null, source_url: null, collected_at: null });
    const s = buildSheet(base({ contacts: [c("x", "Refus@Exemple.test"), c("y", "ok@exemple.test"), c("z", null)], suppressions: [{ email: "refus@exemple.test", full_name: null, company_name: null }] }));
    expect(s.contacts.map((x) => x.id).sort()).toEqual(["y", "z"]);
  });
  it("place les notes vérifiées en tête et repère les actions en retard", () => {
    const s = buildSheet(base({
      notes: [{ id: "n1", authorId: null, body: "a", verified: false, author: null, created_at: "2026-12-01" }, { id: "n2", authorId: null, body: "b", verified: true, author: null, created_at: "2026-01-01" }],
      actions: [{ id: "a1", title: "x", owner: "U", due_date: "2026-12-01", status: "todo", follow_up: null }, { id: "a2", title: "y", owner: "U", due_date: "2026-11-01", status: "done", follow_up: null }],
    }), new Date("2026-12-21"));
    expect(s.notes.map((n) => n.id)).toEqual(["n2", "n1"]);
    expect(s.actions.map((a) => [a.id, a.overdue])).toEqual([["a1", true], ["a2", false]]);
  });
  it("ne produit que des liens de recherche LinkedIn, sans extraction", () => {
    const s = buildSheet(base());
    expect(s.searches.length).toBeGreaterThan(0);
    for (const x of s.searches) expect(x.linkedin).toMatch(/^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
  });
});

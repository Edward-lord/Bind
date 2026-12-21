import { describe, expect, it } from "vitest";
import { ActionInput, ActionPatch, createAction, myActions, updateAction, type ActionRow, type ActionStore } from "../lib/actions";

const NOW = new Date("2026-12-21T10:00:00Z");
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
function mem() {
  const rows = new Map<string, ActionRow>();
  const audits: string[] = [];
  let n = 0;
  const s: ActionStore = {
    async company(id) { return id === "c1" ? { id } : null; },
    async profile(id) { return [U1, U2].includes(id) ? { id } : null; },
    async insight(id) { return id === "i1" ? { companyId: "c1" } : id === "i2" ? { companyId: "autre" } : null; },
    async insert(a) { const id = `a${++n}`; rows.set(id, { id, companyId: a.companyId, companyName: "X", title: a.title, ownerId: a.ownerId, ownerName: null, dueDate: a.dueDate, status: "todo", followUp: a.followUp, insightId: a.insightId }); return id; },
    async get(id) { const r = rows.get(id); return r ? { id, ownerId: r.ownerId, companyId: r.companyId, status: r.status } : null; },
    async update(id, p) { const r = rows.get(id)!; if (p.status) r.status = p.status; if (p.due_date) r.dueDate = p.due_date; if (p.follow_up !== undefined) r.followUp = p.follow_up; },
    async listByOwner(o) { return [...rows.values()].filter((r) => r.ownerId === o); },
    async audit(e) { audits.push(e.event); },
  };
  return { s, rows, audits };
}
const input = (o: Record<string, unknown> = {}) => ActionInput.parse({ title: "Appeler les achats", dueDate: "2027-01-15", ...o });

describe("actions commerciales", () => {
  it("exige un titre et une échéance valides", () => {
    expect(() => ActionInput.parse({ title: "ab", dueDate: "2027-01-15" })).toThrow();
    expect(() => ActionInput.parse({ title: "Appeler", dueDate: "" })).toThrow();
    expect(() => ActionInput.parse({ title: "Appeler", dueDate: "2027-02-31" })).toThrow();
    expect(() => ActionPatch.parse({})).toThrow();
  });
  it("crée l'action avec l'auteur pour responsable et journalise", async () => {
    const m = mem();
    const { id } = await createAction(m.s, { id: U1, role: "commercial" }, "c1", input(), NOW);
    expect(m.rows.get(id)).toMatchObject({ ownerId: U1, status: "todo", dueDate: "2027-01-15" });
    expect(m.audits).toEqual(["action.created"]);
  });
  it("refuse une échéance passée, une entreprise inconnue et un risque d'une autre entreprise", async () => {
    const m = mem();
    const me = { id: U1, role: "commercial" };
    await expect(createAction(m.s, me, "c1", input({ dueDate: "2026-12-20" }), NOW)).rejects.toMatchObject({ status: 422 });
    await expect(createAction(m.s, me, "zz", input(), NOW)).rejects.toMatchObject({ status: 404 });
    await expect(createAction(m.s, me, "c1", input({ insightId: "33333333-3333-4333-8333-333333333333" }), NOW)).rejects.toMatchObject({ status: 422 });
    expect(m.rows.size).toBe(0);
  });
  it("un commercial n'assigne qu'à lui-même ; un administrateur peut désigner un responsable actif", async () => {
    const m = mem();
    await expect(createAction(m.s, { id: U1, role: "commercial" }, "c1", input({ ownerId: U2 }), NOW)).rejects.toMatchObject({ status: 403 });
    const ok = await createAction(m.s, { id: U1, role: "admin" }, "c1", input({ ownerId: U2 }), NOW);
    expect(m.rows.get(ok.id)!.ownerId).toBe(U2);
    await expect(createAction(m.s, { id: U1, role: "admin" }, "c1", input({ ownerId: "44444444-4444-4444-8444-444444444444" }), NOW)).rejects.toMatchObject({ status: 422 });
  });
  it("seul le responsable ou un administrateur modifie l'action", async () => {
    const m = mem();
    const { id } = await createAction(m.s, { id: U1, role: "commercial" }, "c1", input(), NOW);
    await expect(updateAction(m.s, { id: U2, role: "commercial" }, id, { status: "done" }, NOW)).rejects.toMatchObject({ status: 403 });
    await updateAction(m.s, { id: U1, role: "commercial" }, id, { status: "done", followUp: "Rendez-vous pris" }, NOW);
    expect(m.rows.get(id)).toMatchObject({ status: "done", followUp: "Rendez-vous pris" });
    await expect(updateAction(m.s, { id: U1, role: "commercial" }, id, { dueDate: "2020-01-01" }, NOW)).rejects.toMatchObject({ status: 422 });
    await expect(updateAction(m.s, { id: U1 }, "inconnue", { status: "done" }, NOW)).rejects.toMatchObject({ status: 404 });
  });
  it("Mes actions : ouvertes d'abord par échéance, retard signalé", async () => {
    const m = mem();
    const me = { id: U1, role: "commercial" };
    const a = await createAction(m.s, me, "c1", input({ title: "Tardive", dueDate: "2026-12-22" }), NOW);
    await createAction(m.s, me, "c1", input({ title: "Lointaine", dueDate: "2027-03-01" }), NOW);
    const d = await createAction(m.s, me, "c1", input({ title: "Finie", dueDate: "2026-12-21" }), NOW);
    await updateAction(m.s, me, d.id, { status: "done" }, NOW);
    const later = new Date("2026-12-30T10:00:00Z");
    const list = await myActions(m.s, U1, later);
    expect(list.map((x) => [x.title, x.overdue])).toEqual([["Tardive", true], ["Lointaine", false], ["Finie", false]]);
    expect(a.id).toBeTruthy();
  });
});

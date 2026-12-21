import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Faux accès base : mémorise les écritures de la route.
type Call = { table: string; op: string; payload?: unknown; where?: unknown };
const calls: Call[] = [];
let existing: { id: string } | null = null;
vi.mock("@/lib/db", () => ({
  db: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: (col: string, val: unknown) => { calls.push({ table, op: "eq", where: [col, val] }); return q; },
        maybeSingle: async () => ({ data: existing, error: null }),
        insert: async (payload: unknown) => { calls.push({ table, op: "insert", payload }); return { error: null }; },
        update: (payload: unknown) => { calls.push({ table, op: "update", payload }); return q; },
        then: (res: (v: { error: null }) => unknown) => res({ error: null }),
      };
      return q;
    },
  }),
}));

const SECRET_RAW = "secret-fictif-pour-les-tests-1234567890";
const SECRET = "whsec_" + Buffer.from(SECRET_RAW).toString("base64");

function signed(body: object, opts: { tamper?: boolean; ts?: number } = {}) {
  const text = JSON.stringify(body);
  const id = "msg_fictif";
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", SECRET_RAW).update(`${id}.${ts}.${text}`).digest("base64");
  return new Request("http://localhost/api/webhooks/clerk", {
    method: "POST",
    headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1,${opts.tamper ? "AAAA" + sig.slice(4) : sig}` },
    body: opts.tamper ? text.replace("user_1", "user_9") : text,
  });
}

async function post(req: Request) {
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = SECRET;
  const { POST } = await import("../app/api/webhooks/clerk/route");
  return POST(req as never);
}

const user = (extra: object = {}) => ({
  id: "user_1", first_name: "Jeanne", last_name: "Fictive", primary_email_address_id: "e1",
  email_addresses: [{ id: "e1", email_address: "Jeanne@Example.test" }], ...extra,
});

beforeEach(() => { calls.length = 0; existing = null; });

describe("webhook Clerk", () => {
  it("refuse une requête sans signature", async () => {
    const res = await post(new Request("http://localhost/api/webhooks/clerk", { method: "POST", body: "{}" }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it("refuse un corps falsifié ou une mauvaise signature", async () => {
    const res = await post(signed({ type: "user.created", data: user() }, { tamper: true }));
    expect(res.status).toBe(400);
    expect(calls.filter((c) => c.op === "insert")).toHaveLength(0);
  });
  it("refuse un message trop ancien (rejeu)", async () => {
    const res = await post(signed({ type: "user.created", data: user() }, { ts: Math.floor(Date.now() / 1000) - 3600 }));
    expect(res.status).toBe(400);
  });
  it("crée un profil ACTIF pour un utilisateur invité", async () => {
    const res = await post(signed({ type: "user.created", data: user({ public_metadata: { role: "commercial", divisions: ["Moto"] } }) }));
    expect(res.status).toBe(200);
    const ins = calls.find((c) => c.table === "profiles" && c.op === "insert");
    expect(ins?.payload).toEqual({ clerk_user_id: "user_1", email: "jeanne@example.test", full_name: "Jeanne Fictive", role: "commercial", divisions: ["Moto"], active: true });
  });
  it("crée un profil INACTIF sans invitation, et le journalise", async () => {
    const res = await post(signed({ type: "user.created", data: user() }));
    expect(res.status).toBe(200);
    expect((calls.find((c) => c.table === "profiles" && c.op === "insert")?.payload as { active: boolean }).active).toBe(false);
    expect((calls.find((c) => c.table === "audit_log")?.payload as { event: string }).event).toBe("profile.created_inactive");
  });
  it("user.updated ne change jamais le rôle ni l'activation", async () => {
    existing = { id: "p1" };
    const res = await post(signed({ type: "user.updated", data: user({ public_metadata: { role: "admin" } }) }));
    expect(res.status).toBe(200);
    const upd = calls.find((c) => c.table === "profiles" && c.op === "update");
    expect(upd?.payload).toEqual({ email: "jeanne@example.test", full_name: "Jeanne Fictive" });
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });
  it("user.deleted désactive le profil sans le supprimer", async () => {
    const res = await post(signed({ type: "user.deleted", data: { id: "user_1", deleted: true } }));
    expect(res.status).toBe(200);
    expect(calls.find((c) => c.table === "profiles" && c.op === "update")?.payload).toEqual({ active: false });
  });
});

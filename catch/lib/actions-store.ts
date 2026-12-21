// Implémentation Supabase de ActionStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { ActionRow, ActionStatus, ActionStore } from "./actions";

export function supabaseActionStore(): ActionStore {
  return {
    async company(id) { return must(await db().from("companies").select("id").eq("id", id).maybeSingle<{ id: string }>(), "les entreprises"); },
    async profile(id) { return must(await db().from("profiles").select("id").eq("id", id).eq("active", true).maybeSingle<{ id: string }>(), "les profils"); },
    async insight(id) {
      const r = must(await db().from("insights").select("company_id").eq("id", id).maybeSingle<{ company_id: string }>(), "les risques");
      return r ? { companyId: r.company_id } : null;
    },
    async insert(a) {
      return must(await db().from("actions").insert({ company_id: a.companyId, title: a.title, owner_id: a.ownerId, due_date: a.dueDate, insight_id: a.insightId, follow_up: a.followUp }).select("id").single<{ id: string }>(), "les actions").id;
    },
    async get(id) {
      const r = must(await db().from("actions").select("id, owner_id, company_id, status").eq("id", id).maybeSingle<{ id: string; owner_id: string; company_id: string; status: ActionStatus }>(), "les actions");
      return r ? { id: r.id, ownerId: r.owner_id, companyId: r.company_id, status: r.status } : null;
    },
    async update(id, patch) {
      must(await db().from("actions").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("id"), "les actions");
    },
    async listByOwner(ownerId) {
      type R = { id: string; company_id: string; title: string; owner_id: string; due_date: string; status: ActionStatus; follow_up: string | null; insight_id: string | null; companies: { name: string } | null; owner: { full_name: string | null } | null };
      const rows = must(await db().from("actions").select("id, company_id, title, owner_id, due_date, status, follow_up, insight_id, companies(name), owner:profiles!owner_id(full_name)").eq("owner_id", ownerId).limit(500).returns<R[]>(), "les actions");
      return rows.map((r): ActionRow => ({ id: r.id, companyId: r.company_id, companyName: r.companies?.name ?? "—", title: r.title, ownerId: r.owner_id, ownerName: r.owner?.full_name ?? null, dueDate: r.due_date, status: r.status, followUp: r.follow_up, insightId: r.insight_id }));
    },
    async audit(e) {
      await db().from("audit_log").insert({ actor_id: e.actorId, event: e.event, entity_type: "action", entity_id: e.entityId, details: e.details });
    },
  };
}

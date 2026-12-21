// Implémentation Supabase de ContactsStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { ContactsStore } from "./contacts-find";

export function supabaseContactsStore(): ContactsStore {
  return {
    async existing(companyId) {
      const acc = must(await db().from("companies").select("account_id").eq("id", companyId).maybeSingle<{ account_id: string | null }>(), "les entreprises");
      const q = db().from("contacts").select("first_name, last_name, email").limit(2000);
      return must(await (acc?.account_id ? q.or(`company_id.eq.${companyId},account_id.eq.${acc.account_id}`) : q.eq("company_id", companyId)), "les contacts") as { first_name: string | null; last_name: string | null; email: string | null }[];
    },
    async suppressions() { return must(await db().from("suppression_list").select("email, full_name, company_name"), "la liste d'exclusion") as { email: string; full_name: string | null; company_name: string | null }[]; },
    async insert(companyId, contacts) {
      const rows = contacts.map((c) => ({ company_id: companyId, first_name: c.firstName, last_name: c.lastName, job_title: c.jobTitle, email: c.email, phone: c.phone, source_kind: c.sourceKind, source_url: c.sourceUrl, collected_at: c.collectedAt, retention_until: c.retentionUntil }));
      must(await db().from("contacts").insert(rows).select("id"), "les contacts");
      return rows.length;
    },
    async audit(e) { await db().from("audit_log").insert({ actor_id: e.actorId, event: e.event, entity_type: "company", entity_id: e.entityId, details: e.details }); },
  };
}

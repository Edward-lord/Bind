// Lecture des entreprises connues et création d'une entreprise saisie (P4-5).
import "server-only";
import { db, must, selectAll } from "./db";
import type { CompanyCreateStore, Known } from "./client-search";

export async function loadKnown(): Promise<Known[]> {
  type Row = { id: string; name: string; aliases: string[] | null; siren: string | null; website: string | null; accounts: { name: string } | null };
  const [companies, sites] = await Promise.all([
    selectAll<Row>((a, b) => db().from("companies").select("id, name, aliases, siren, website, accounts(name)").range(a, b)),
    selectAll<{ company_id: string; city: string | null }>((a, b) => db().from("sites").select("company_id, city").eq("site_type", "siege").range(a, b)),
  ]);
  const city = new Map(sites.map((s) => [s.company_id, s.city]));
  return companies.map((c) => ({ id: c.id, name: c.name, aliases: c.aliases ?? [], crmName: c.accounts?.name ?? null, siren: c.siren, website: c.website, city: city.get(c.id) ?? null }));
}

export function supabaseCompanyCreateStore(): CompanyCreateStore {
  return {
    async bySiren(siren) { return must(await db().from("companies").select("id, name").eq("siren", siren).maybeSingle<{ id: string; name: string }>(), "les entreprises"); },
    async insert(c) {
      return must(await db().from("companies").insert({ name: c.name, siren: c.siren, website: c.website }).select("id").single<{ id: string }>(), "les entreprises").id;
    },
    async audit(e) { await db().from("audit_log").insert({ actor_id: e.actorId, event: e.event, entity_type: "company", entity_id: e.entityId, details: e.details }); },
  };
}

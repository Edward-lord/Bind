// Implémentation Supabase de ImportStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { ImportStore } from "./crm-accounts";
import type { ContactsStore } from "./crm-contacts";
import type { Competitor, CompetitorStore } from "./competitors";

export function supabaseImportStore(): ImportStore & ContactsStore {
  return {
    async createImport(row) {
      const res = await db().from("imports").insert({ ...row, status: "running" }).select("id").single<{ id: string }>();
      return must(res, "les imports").id;
    },
    async existingAccountIds(crmIds) {
      const rows = must(await db().from("accounts").select("crm_id").in("crm_id", crmIds).returns<{ crm_id: string }[]>(), "les comptes");
      return new Set(rows.map((r) => r.crm_id));
    },
    async upsertAccounts(rows) {
      must(await db().from("accounts").upsert(rows, { onConflict: "crm_id" }), "les comptes");
    },
    async accountIdsByCrmId(crmIds) {
      const rows = must(await db().from("accounts").select("id, crm_id").in("crm_id", crmIds).returns<{ id: string; crm_id: string }[]>(), "les comptes");
      return new Map(rows.map((r) => [r.crm_id, r.id]));
    },
    async existingContactIds(crmIds) {
      const rows = must(await db().from("contacts").select("crm_id").in("crm_id", crmIds).returns<{ crm_id: string }[]>(), "les contacts");
      return new Set(rows.map((r) => r.crm_id));
    },
    async upsertContacts(rows) {
      must(await db().from("contacts").upsert(rows, { onConflict: "crm_id" }), "les contacts");
    },
    async finishImport(id, patch) {
      must(await db().from("imports").update(patch).eq("id", id), "les imports");
    },
  };
}

const COMP_COLS = "id, name, website, siren, divisions, sectors";

export function supabaseCompetitorStore(): CompetitorStore {
  return {
    async list() {
      return must(await db().from("competitors").select(COMP_COLS).order("name").returns<Competitor[]>(), "les concurrents");
    },
    async get(id) {
      return must(await db().from("competitors").select(COMP_COLS).eq("id", id).maybeSingle<Competitor>(), "les concurrents");
    },
    async insert(f) {
      return must(await db().from("competitors").insert(f).select(COMP_COLS).single<Competitor>(), "les concurrents");
    },
    async update(id, f) {
      return must(await db().from("competitors").update(f).eq("id", id).select(COMP_COLS).single<Competitor>(), "les concurrents");
    },
    async remove(id) {
      must(await db().from("competitors").delete().eq("id", id), "les concurrents");
    },
    async countLinks(id) {
      const r = await db().from("relationships").select("id", { count: "exact", head: true }).eq("competitor_id", id);
      if (r.error) throw new Error(`Erreur d'accès aux liens : ${r.error.message}`);
      return r.count ?? 0;
    },
  };
}

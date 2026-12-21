// Implémentation Supabase de CollectionStore (clé de service, côté serveur uniquement).
import "server-only";
import { db, must } from "./db";
import type { CollectionStore, CompanyRef, CompetitorRef, JobRow, StoredEvidence } from "./collection";

const num = (v: unknown) => Number(v ?? 0);

function toJob(r: Record<string, unknown>): JobRow {
  return { ...(r as unknown as JobRow), pages_count: num(r.pages_count), cost_eur: num(r.cost_eur), max_cost_eur: num(r.max_cost_eur), errors: (r.errors as JobRow["errors"]) ?? [], state: (r.state as JobRow["state"]) ?? {} };
}

export function supabaseCollectionStore(): CollectionStore {
  return {
    async claim(jobId) {
      const rows = must(await db().rpc("claim_job", { p_id: jobId }), "les collectes") as Record<string, unknown>[] | null;
      return rows && rows.length > 0 ? toJob(rows[0]) : null;
    },
    async save(jobId, patch) {
      must(await db().from("jobs").update({ ...patch, updated_at: new Date().toISOString(), heartbeat_at: new Date().toISOString() }).eq("id", jobId), "les collectes");
    },
    async competitor(id) {
      return must(await db().from("competitors").select("id, name, website").eq("id", id).maybeSingle<CompetitorRef>(), "les concurrents");
    },
    async competitors() {
      return must(await db().from("competitors").select("id, name, website").order("name").returns<CompetitorRef[]>(), "les concurrents");
    },
    async company(id) {
      const r = must(await db().from("companies").select("id, name, aliases").eq("id", id).maybeSingle<{ id: string; name: string; aliases: string[] }>(), "les entreprises");
      return r ? ({ id: r.id, name: r.name, aliases: r.aliases ?? [] } satisfies CompanyRef) : null;
    },
    async companies() {
      const rows = must(await db().from("companies").select("id, name, aliases").order("name").limit(20000).returns<{ id: string; name: string; aliases: string[] }[]>(), "les entreprises");
      return rows.map((r) => ({ id: r.id, name: r.name, aliases: r.aliases ?? [] }));
    },
    async monthSpendEur(now) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
      const rows = must(await db().from("jobs").select("cost_eur").gte("created_at", start).returns<{ cost_eur: number }[]>(), "les collectes");
      return rows.reduce((s, r) => s + num(r.cost_eur), 0);
    },
    async knownDocuments(url) {
      return must(await db().from("documents").select("url, content_hash").eq("url", url).returns<{ url: string; content_hash: string }[]>(), "les documents");
    },
    async saveDocument(doc, jobId) {
      const row = must(
        await db().from("documents").upsert({ url: doc.url, doc_type: doc.doc_type, published_at: doc.published_at, content: doc.content, content_hash: doc.content_hash, job_id: jobId }, { onConflict: "url,content_hash" }).select("id").single<{ id: string }>(),
        "les documents",
      );
      return row.id;
    },
    async relationship(companyId, competitorId) {
      return must(
        await db().from("relationships").select("id, review").eq("company_id", companyId).eq("competitor_id", competitorId).maybeSingle<{ id: string; review: "pending" | "approved" | "rejected" }>(),
        "les liens",
      );
    },
    async upsertRelationship(companyId, competitorId, proof) {
      // Seules ces colonnes sont écrites : review, reviewed_by, reviewed_at et correction ne sont jamais touchés.
      const row = must(
        await db().from("relationships").upsert({ company_id: companyId, competitor_id: competitorId, proof, updated_at: new Date().toISOString() }, { onConflict: "company_id,competitor_id" }).select("id").single<{ id: string }>(),
        "les liens",
      );
      return row.id;
    },
    async addEvidence(e) {
      const res = await db().from("evidences").insert({
        relationship_id: e.relationshipId, document_id: e.documentId, quote: e.quote, reasoning: e.reasoning,
        quote_verified: true, strength: e.strength, polarity: e.polarity,
      });
      if (res.error && res.error.code !== "23505") throw new Error(`Erreur d'accès aux indices : ${res.error.message}`); // 23505 : déjà enregistré (reprise)
    },
    async evidences(relationshipId) {
      type Row = { strength: "explicit" | "indirect"; polarity: "supports" | "contradicts"; quote_verified: boolean; documents: { url: string; published_at: string | null } | null; internal_notes: { id: string; verified: boolean } | null };
      const rows = must(
        await db().from("evidences").select("strength, polarity, quote_verified, documents(url, published_at), internal_notes(id, verified)").eq("relationship_id", relationshipId).returns<Row[]>(),
        "les indices",
      );
      return rows.map((r): StoredEvidence => ({ strength: r.strength, polarity: r.polarity, quoteVerified: r.quote_verified, document: r.documents ? { url: r.documents.url, publishedAt: r.documents.published_at } : null, note: r.internal_notes }));
    },
  };
}

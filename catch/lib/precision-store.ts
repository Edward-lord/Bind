// Implémentation Supabase de PrecisionStore et lectures de synthèse (clé de service, serveur uniquement).
import "server-only";
import { db, must } from "./db";
import { summarize, type PrecisionStore, type Summary, type Verdict } from "./precision";
import { linksByIds, type LinkItem } from "./links-query";

export function supabasePrecisionStore(): PrecisionStore {
  return {
    async eligibleIds() {
      const rel = must(await db().from("relationships").select("id").eq("proof", "confirmed").limit(20000).returns<{ id: string }[]>(), "les liens");
      const used = must(await db().from("precision_judgments").select("relationship_id").limit(50000).returns<{ relationship_id: string }[]>(), "les jugements");
      const taken = new Set(used.map((u) => u.relationship_id));
      return rel.map((r) => r.id).filter((id) => !taken.has(id));
    },
    async createSample(row) {
      const s = must(await db().from("precision_samples").insert({ created_by: row.createdBy, seed: row.seed, size: row.size }).select("id").single<{ id: string }>(), "les échantillons");
      must(await db().from("precision_judgments").insert(row.relationshipIds.map((id) => ({ sample_id: s.id, relationship_id: id }))), "les jugements");
      return s.id;
    },
    async judge(sampleId, relId, by, verdict, note, at) {
      const cur = must(await db().from("precision_judgments").select("id, judged_by").eq("sample_id", sampleId).eq("relationship_id", relId).maybeSingle<{ id: string; judged_by: string | null }>(), "les jugements");
      if (!cur) return "notFound";
      if (cur.judged_by && cur.judged_by !== by) return "taken";
      const res = await db().from("precision_judgments").update({ verdict, note, judged_by: by, judged_at: at }).eq("id", cur.id);
      if (res.error) {
        if (res.error.code === "23514") return "self"; // trigger d'indépendance
        throw new Error(`Erreur d'accès aux jugements : ${res.error.message}`);
      }
      return "ok";
    },
  };
}

export type SampleView = { id: string; created_at: string; seed: number; size: number; summary: Summary };

export async function listSamples(): Promise<{ samples: SampleView[]; overall: Summary }> {
  const samples = must(await db().from("precision_samples").select("id, created_at, seed, size").order("created_at", { ascending: false }).limit(50).returns<{ id: string; created_at: string; seed: number; size: number }[]>(), "les échantillons");
  const judg = must(await db().from("precision_judgments").select("sample_id, verdict").limit(50000).returns<{ sample_id: string; verdict: Verdict | null }[]>(), "les jugements");
  const by = new Map<string, (Verdict | null)[]>();
  for (const j of judg) by.set(j.sample_id, [...(by.get(j.sample_id) ?? []), j.verdict]);
  return { samples: samples.map((s) => ({ ...s, summary: summarize(by.get(s.id) ?? []) })), overall: summarize(judg.map((j) => j.verdict)) };
}

export type SampleItem = { link: LinkItem; verdict: Verdict | null; note: string | null; judged_at: string | null };
export async function sampleItems(sampleId: string): Promise<SampleItem[]> {
  const rows = must(await db().from("precision_judgments").select("relationship_id, verdict, note, judged_at").eq("sample_id", sampleId).returns<{ relationship_id: string; verdict: Verdict | null; note: string | null; judged_at: string | null }[]>(), "les jugements");
  const links = new Map((await linksByIds(rows.map((r) => r.relationship_id))).map((l) => [l.id, l]));
  return rows.filter((r) => links.has(r.relationship_id)).map((r) => ({ link: links.get(r.relationship_id)!, verdict: r.verdict, note: r.note, judged_at: r.judged_at }));
}

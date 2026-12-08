import "server-only";
import { db, must, selectAll } from "./db";
import type { SectorItem } from "./secteur";

export type ExTarget = {
  id: string; company: string; competitors: string[]; status: string; kind: string; overlap: string | null; cat_status: string | null; cat_account: string | null; cat_owner: string | null;
  segment: string | null; segment_type: string | null; sector: string | null; sub_sector: string | null; business_line: string | null; priority: string; score: number; confidence: number;
  summary: string | null; angle: string | null; reasoning: string | null; signals: string[]; actions: string[]; services: string[]; roles: string[];
  registry: { siren?: string; ville?: string; departement?: string; effectif?: string; naf_label?: string; dirigeants?: { nom: string; qualite: string | null }[] } | null;
  evidence_count: number; verified_count: number; pipeline_status: string; assessed_at: string | null; norms: string[];
};
export type ExEvidence = { company_norm: string; competitor: string; relation: string; strength: string; verified: boolean; quote: string; url: string; source: string; date: string | null };
export type ExCompetitor = { id: string; name: string; website: string | null; sectors: string[]; activities: string[]; known_clients: string[]; insights: { summary?: string; strengths?: string[]; recent_moves?: string[]; threat_level?: string } | null };
export type ExSignal = { competitor_name: string; kind: string; title: string; url: string; source: string | null; published_at: string | null };
export type ExportData = { targets: ExTarget[]; evidence: ExEvidence[]; competitors: ExCompetitor[]; signals: ExSignal[]; sector: SectorItem[]; contacts: { account_name: string; name: string; title: string | null; email: string | null; mobile: string | null }[]; generatedAt: Date };

export async function loadExportData(sector: SectorItem[] = []): Promise<ExportData> {
  const targets = (await selectAll<ExTarget>((f, t) => db().from("targets").select("*").order("score", { ascending: false }).range(f, t))).filter((t) => t.sector !== "Hors périmètre");
  const competitors = must(await db().from("competitors").select("id,name,website,sectors,activities,known_clients,insights").order("name"), "concurrents") as ExCompetitor[];
  const names = new Map(competitors.map((c) => [c.id, c.name]));
  const ev = await selectAll<{ company_norm: string; relation: string; strength: string; verified: boolean; quote: string; competitor_id: string; documents: { url: string; source: string; published_at: string | null } | null }>(
    (f, t) => db().from("mentions").select("company_norm,relation,strength,verified,quote,competitor_id,documents(url,source,published_at)").in("relation", ["client", "signal_prospect"]).range(f, t),
  );
  const signals = must(await db().from("signals").select("competitor_name,kind,title,url,source,published_at").gte("published_at", new Date(Date.now() - 90 * 86400_000).toISOString()).order("published_at", { ascending: false }).limit(1000), "signaux") as ExSignal[];
  const contacts = await selectAll<ExportData["contacts"][number]>((f, t) => db().from("cat_contacts").select("account_name,name,title,email,mobile").range(f, t));
  return {
    targets,
    competitors,
    evidence: ev.map((e) => ({ company_norm: e.company_norm, competitor: names.get(e.competitor_id) ?? "?", relation: e.relation, strength: e.strength, verified: e.verified, quote: e.quote, url: e.documents?.url ?? "", source: e.documents?.source ?? "", date: e.documents?.published_at?.slice(0, 10) ?? null })),
    signals,
    sector,
    contacts,
    generatedAt: new Date(),
  };
}

// Planification des tâches IA (extraction, évaluation, synthèse) avec cache : rien n'est réévalué s'il n'a pas changé.
import "server-only";
import { db, must, selectAll } from "./db";
import { createJob } from "./jobs";
import { LIMITS, clip } from "./prompts";
import { evaluationPayload, type EvidenceItem } from "./targets-db";
import { getCatProfile } from "./settings";
import { sha256Hex } from "./crypto";
import { normName } from "./normalize";

async function pendingJobs(kind: string): Promise<{ input: { data: Record<string, unknown>; meta?: Record<string, unknown> } }[]> {
  return must(await db().from("ai_jobs").select("input").eq("kind", kind).in("status", ["en_attente", "en_cours"]).limit(2000), "la file") as { input: { data: Record<string, unknown>; meta?: Record<string, unknown> } }[];
}

type Doc = { id: string; competitor_id: string; title: string | null; url: string; source: string; text: string | null; published_at: string | null };

export async function planExtraction(competitorId?: string) {
  // Lecture légère : seuls les identifiants des documents déjà en file (pas leurs textes).
  const queued = must(
    await db().from("ai_jobs").select("doc_ids:input->meta->doc_ids").eq("kind", "extraire_mentions").in("status", ["en_attente", "en_cours"]).limit(2000),
    "la file",
  ) as unknown as { doc_ids: string[] | null }[];
  const pending = new Set(queued.flatMap((j) => j.doc_ids ?? []));
  const docs = await selectAll<Doc>((f, t) => {
    let q = db().from("documents").select("id,competitor_id,title,url,source,published_at").is("analyzed_hash", null).order("created_at").range(f, t);
    if (competitorId) q = q.eq("competitor_id", competitorId);
    return q as unknown as PromiseLike<{ data: Doc[] | null; error: { message: string } | null }>;
  });
  const todo = docs.filter((d) => !pending.has(d.id));
  const byComp = new Map<string, Doc[]>();
  for (const d of todo) { if (!byComp.has(d.competitor_id)) byComp.set(d.competitor_id, []); byComp.get(d.competitor_id)!.push(d); }
  const batches: { competitor_id: string; ids: string[] }[] = [];
  for (const [cid, list] of byComp) for (let i = 0; i < list.length; i += LIMITS.docsPerExtraction) batches.push({ competitor_id: cid, ids: list.slice(i, i + LIMITS.docsPerExtraction).map((d) => d.id) });
  return { documents: todo.length, batches };
}

export async function startExtraction(userId: string, competitorId?: string) {
  const plan = await planExtraction(competitorId);
  const comps = new Map((must(await db().from("competitors").select("id,name"), "concurrents") as { id: string; name: string }[]).map((c) => [c.id, c.name]));
  const ids: string[] = [];
  for (const b of plan.batches) {
    const docs = must(await db().from("documents").select("id,title,url,source,text,published_at").in("id", b.ids), "documents") as Doc[];
    const job = await createJob(
      "extraire_mentions",
      {
        concurrent: comps.get(b.competitor_id) ?? "",
        documents: docs.map((d) => ({ id: d.id, titre: d.title, url: d.url, source: d.source, date: d.published_at?.slice(0, 10) ?? null, texte: clip(d.text, LIMITS.docChars) })),
      },
      { subject: comps.get(b.competitor_id), userId, meta: { competitor_id: b.competitor_id, doc_ids: b.ids } },
    );
    ids.push(job.id);
  }
  return ids;
}

type T = { id: string; company: string; norms: string[]; cat_status: string | null; cat_account: string | null; overlap: string | null; competitors: string[]; registry: unknown; eval_hash: string | null; sector: string | null };

/** Liste les entreprises dont l'évaluation doit être (re)faite : hash des preuves + notes + profil changé, ou forcé. */
export async function planEvaluation(opts: { force?: boolean; ids?: string[] } = {}) {
  const pending = new Set((await pendingJobs("evaluer_entreprise")).map((j) => String(j.input.meta?.target_id ?? "")));
  let targets = await selectAll<T>((f, t) => db().from("targets").select("id,company,norms,cat_status,cat_account,overlap,competitors,registry,eval_hash,sector").range(f, t));
  if (opts.ids?.length) targets = targets.filter((t) => opts.ids!.includes(t.id));
  targets = targets.filter((t) => !pending.has(t.id));
  const allNorms = [...new Set(targets.flatMap((t) => t.norms))];
  // Préchargement en masse des preuves et notes (évite une requête par entreprise).
  const evidenceByNorm = new Map<string, EvidenceItem[]>();
  for (let i = 0; i < allNorms.length; i += 150) {
    const rows = must(
      await db().from("mentions").select("company_norm,relation,strength,verified,quote,competitors(name),documents(url,source,title,published_at)").in("company_norm", allNorms.slice(i, i + 150)).in("relation", ["client", "signal_prospect"]).limit(5000),
      "preuves",
    ) as unknown as { company_norm: string; relation: string; strength: string; verified: boolean; quote: string; competitors: { name: string } | null; documents: { url: string; source: string; title: string | null; published_at: string | null } | null }[];
    for (const r of rows) {
      if (!evidenceByNorm.has(r.company_norm)) evidenceByNorm.set(r.company_norm, []);
      evidenceByNorm.get(r.company_norm)!.push({ n: 0, competitor: r.competitors?.name ?? "?", relation: r.relation, strength: r.strength, verified: r.verified, quote: r.quote, url: r.documents?.url ?? "", source: r.documents?.source ?? "", title: r.documents?.title ?? null, published_at: r.documents?.published_at ?? null });
    }
  }
  const notes = await selectAll<{ subject_norm: string; content: string; created_at: string }>((f, t) => db().from("notes").select("subject_norm,content,created_at").eq("scope", "entreprise").order("created_at", { ascending: false }).range(f, t));
  const profile = await getCatProfile();

  const todo: { target: T; data: Record<string, unknown>; hash: string }[] = [];
  for (const t of targets) {
    const ev = t.norms.flatMap((n) => evidenceByNorm.get(n) ?? []).sort((a, b) => Number(b.verified) - Number(a.verified) || (a.relation === "client" ? -1 : 1));
    const tn = notes.filter((n) => n.subject_norm === normName(t.company));
    const { data, hash } = await evaluationPayload(t, ev, tn, profile);
    if (opts.force || t.eval_hash !== hash) todo.push({ target: t, data, hash });
  }
  return todo;
}

export async function startEvaluation(userId: string, opts: { force?: boolean; ids?: string[] } = {}) {
  const todo = await planEvaluation(opts);
  const ids: string[] = [];
  for (const x of todo) {
    const job = await createJob("evaluer_entreprise", x.data, { subject: x.target.company, userId, meta: { target_id: x.target.id, hash: x.hash } });
    ids.push(job.id);
  }
  return ids;
}

export async function competitorSynthesisData(competitorId: string) {
  const c = must(await db().from("competitors").select("id,name,website").eq("id", competitorId).single(), "concurrent") as { id: string; name: string; website: string | null };
  const docs = must(await db().from("documents").select("title,source,published_at,url").eq("competitor_id", competitorId).order("published_at", { ascending: false, nullsFirst: false }).limit(40), "documents") as { title: string | null; source: string; published_at: string | null; url: string }[];
  const ms = must(await db().from("mentions").select("company,relation,verified,quote").eq("competitor_id", competitorId).in("relation", ["client", "signal_prospect", "partenaire"]).order("verified", { ascending: false }).limit(40), "mentions") as { company: string; relation: string; verified: boolean; quote: string }[];
  const data = {
    concurrent: c.name,
    site: c.website,
    titres_documents: docs.map((d) => `${d.published_at?.slice(0, 10) ?? "s.d."} [${d.source}] ${clip(d.title, 160)}`),
    mentions: ms.map((m) => ({ entreprise: m.company, relation: m.relation, verifiee: m.verified, extrait: clip(m.quote, 240) })),
  };
  return { competitor: c, data, hash: await sha256Hex(JSON.stringify(data)) };
}

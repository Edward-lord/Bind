import "server-only";
import { db, must, selectAll } from "./db";
import { computeTargets, type AccountRow, type MentionRow } from "./targets";
import { getManualClients, getCatProfile } from "./settings";
import { sha256Hex } from "./crypto";
import { LIMITS, PROMPT_VERSION, clip } from "./prompts";
import { normName } from "./normalize";
import { matchSegments } from "./segments";
import { CAT_STATUS_LABEL } from "./crm";

export async function loadAccounts(): Promise<AccountRow[]> {
  return selectAll<AccountRow>((f, t) => db().from("cat_accounts").select("name,name_norm,cat_status,owner").range(f, t));
}

/** Recalcule la table targets depuis les mentions (conserve les évaluations, le suivi et le registre). */
export async function recomputeTargets(): Promise<{ count: number }> {
  const comps = must(await db().from("competitors").select("id,name"), "concurrents") as { id: string; name: string }[];
  const names = new Map(comps.map((c) => [c.id, c.name]));
  const raw = await selectAll<{ company: string; company_norm: string; relation: MentionRow["relation"]; strength: MentionRow["strength"]; verified: boolean; competitor_id: string }>(
    (f, t) => db().from("mentions").select("company,company_norm,relation,strength,verified,competitor_id").in("relation", ["client", "signal_prospect"]).range(f, t),
  );
  const mentions: MentionRow[] = raw.filter((m) => names.has(m.competitor_id)).map((m) => ({ ...m, competitor_name: names.get(m.competitor_id)! }));
  const rows = computeTargets(mentions, await loadAccounts(), await getManualClients());
  const existing = await selectAll<{ id: string; company_norm: string }>((f, t) => db().from("targets").select("id,company_norm").range(f, t));
  const keep = new Set(rows.map((r) => r.company_norm));
  const toDelete = existing.filter((e) => !keep.has(e.company_norm)).map((e) => e.id);
  for (let i = 0; i < toDelete.length; i += 200) must(await db().from("targets").delete().in("id", toDelete.slice(i, i + 200)), "cibles");
  const now = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 200) {
    must(await db().from("targets").upsert(rows.slice(i, i + 200).map((r) => ({ ...r, updated_at: now })), { onConflict: "company_norm" }), "cibles");
  }
  return { count: rows.length };
}

/** Re-rapproche les cibles existantes avec le CRM (après import ou déclaration d'un client). */
export async function refreshCrmLinks(): Promise<void> {
  await recomputeTargets();
}

export type EvidenceItem = { n: number; competitor: string; relation: string; strength: string; verified: boolean; quote: string; url: string; source: string; title: string | null; published_at: string | null };

export async function targetEvidence(norms: string[], limit = 200): Promise<EvidenceItem[]> {
  if (!norms.length) return [];
  const res = await db()
    .from("mentions")
    .select("company_norm,relation,strength,verified,quote,competitor_id,competitors(name),documents(url,source,title,published_at)")
    .in("company_norm", norms)
    .limit(limit);
  const rows = must(res, "preuves") as unknown as {
    relation: string; strength: string; verified: boolean; quote: string;
    competitors: { name: string } | null; documents: { url: string; source: string; title: string | null; published_at: string | null } | null;
  }[];
  return rows
    .sort((a, b) => Number(b.verified) - Number(a.verified) || (a.relation === "client" ? -1 : 1))
    .map((r, i) => ({
      n: i + 1,
      competitor: r.competitors?.name ?? "?",
      relation: r.relation,
      strength: r.strength,
      verified: r.verified,
      quote: r.quote,
      url: r.documents?.url ?? "",
      source: r.documents?.source ?? "",
      title: r.documents?.title ?? null,
      published_at: r.documents?.published_at ?? null,
    }));
}

export async function notesFor(subject: string): Promise<{ content: string; created_at: string }[]> {
  const res = await db().from("notes").select("content,created_at").eq("subject_norm", normName(subject)).order("created_at", { ascending: false }).limit(20);
  return must(res, "notes") as { content: string; created_at: string }[];
}

type EvalTarget = { company: string; norms: string[]; cat_status: string | null; cat_account: string | null; overlap: string | null; competitors: string[]; registry: unknown };

/** Construit les données d'évaluation + hash de cache (preuves + notes + profil CAT) à partir d'éléments préchargés. */
export async function evaluationPayload(target: EvalTarget, allEvidence: EvidenceItem[], notes: { content: string; created_at: string }[], profile: string) {
  const evidence = allEvidence.filter((e) => e.relation === "client" || e.relation === "signal_prospect").slice(0, LIMITS.evidencePerCompany);
  const seg = matchSegments(target.company).slice(0, 3).map((m) => `${m.segment.labelEn} — compte ${m.type === "actuel" ? "actuel" : "cible"} CAT (${m.name}${m.kind === "approx" ? ", rapprochement approximatif" : ""})`);
  const reg = target.registry as { naf_label?: string; effectif?: string; departement?: string; ville?: string } | null;
  const data = {
    entreprise: target.company,
    statut_crm_cat: target.cat_status ? `${CAT_STATUS_LABEL[target.cat_status as keyof typeof CAT_STATUS_LABEL] ?? target.cat_status} (compte « ${target.cat_account} », rapprochement ${target.overlap === "approx" ? "APPROXIMATIF" : "exact"})` : "Absent du CRM CAT",
    typologie_cat: seg.length ? seg : ["Hors typologie déclarée"],
    concurrents: target.competitors,
    registre: reg ? { activite: reg.naf_label, effectif: reg.effectif, departement: reg.departement, ville: reg.ville } : null,
    preuves: evidence.map((e, i) => ({
      n: i + 1,
      concurrent: e.competitor,
      relation: e.relation,
      force: e.strength,
      verifiee: e.verified,
      extrait: clip(e.quote, LIMITS.quoteChars),
      source: e.source,
      url: e.url,
      date: e.published_at?.slice(0, 10) ?? null,
    })),
    notes_internes: clip(notes.map((n) => `(${n.created_at.slice(0, 10)}) ${n.content}`).join("\n"), LIMITS.notesChars),
    profil_cat: profile,
  };
  const hash = await sha256Hex(
    JSON.stringify({ v: PROMPT_VERSION, e: data.preuves.map((p) => [p.extrait, p.verifiee, p.relation, p.concurrent]), n: data.notes_internes, p: profile, c: data.statut_crm_cat }),
  );
  return { data, hash };
}

export async function evaluationData(target: EvalTarget) {
  const [ev, notes, profile] = await Promise.all([targetEvidence(target.norms), notesFor(target.company), getCatProfile()]);
  return evaluationPayload(target, ev, notes, profile);
}

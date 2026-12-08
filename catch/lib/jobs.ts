// File de tâches IA (ai_jobs). L'application ne contient aucune IA : Claude traite la file sur l'abonnement
// de l'utilisateur (poste Claude local ou mode manuel). Tout résultat est validé avant enregistrement.
import "server-only";
import { ZodError } from "zod";
import { db, must } from "./db";
import { buildPrompt, instructionsFor, MODEL_FOR, PROMPT_VERSION } from "./prompts";
import {
  chatSchema, competitorSynthesisSchema, evaluationSchema, extractionSchema, parsePlan,
  type JobKind, type JobStatus,
} from "./schemas";
import { verifyQuote, capEvaluation, type MentionLite } from "./evidence";
import { normName, isUnidentified } from "./normalize";
import { recomputeTargets } from "./targets-db";
import { sha256Hex } from "./crypto";
import { getManualClients, setSetting } from "./settings";

export type Job = {
  id: string;
  kind: JobKind;
  subject: string | null;
  input: { instructions: string; data: Record<string, unknown>; model: "light" | "capable"; prompt_version: string; meta?: Record<string, unknown> };
  status: JobStatus;
  result: unknown;
  error: string | null;
  attempts: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export const MAX_RESULT_BYTES = 200_000;
export const STALE_MINUTES = 10;

export class ResultValidationError extends Error {}

export async function createJob(kind: JobKind, data: Record<string, unknown>, opts: { subject?: string; userId?: string; meta?: Record<string, unknown> } = {}): Promise<Job> {
  const input = { instructions: instructionsFor(kind), data, model: MODEL_FOR[kind], prompt_version: PROMPT_VERSION, meta: opts.meta ?? {} };
  const res = await db().from("ai_jobs").insert({ kind, input, subject: opts.subject ?? null, created_by: opts.userId ?? null }).select("*").single();
  return must(res, "la file de tâches") as Job;
}

export function jobPrompt(job: Pick<Job, "input">): string {
  return buildPrompt(job.input.instructions, job.input.data);
}

export async function getJob(id: string): Promise<Job | null> {
  const res = await db().from("ai_jobs").select("*").eq("id", id).maybeSingle();
  return must(res, "la file de tâches") as Job | null;
}

/** Transitions autorisées entre états de tâche. */
export const TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  en_attente: ["en_cours", "terminee", "erreur"], // terminee : mode manuel
  en_cours: ["terminee", "erreur", "en_attente"],
  terminee: ["en_attente"], // « Recalculer »
  erreur: ["en_attente", "terminee"], // relance ou collage manuel
};
export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Réserve la plus ancienne tâche en attente (les tâches en cours depuis trop longtemps sont remises en file). */
export async function claimNext(): Promise<Job | null> {
  const stale = new Date(Date.now() - STALE_MINUTES * 60_000).toISOString();
  await db().from("ai_jobs").update({ status: "en_attente" }).eq("status", "en_cours").lt("started_at", stale);
  for (let i = 0; i < 5; i++) {
    const res = await db().from("ai_jobs").select("id,attempts").eq("status", "en_attente").order("created_at", { ascending: true }).limit(1);
    const rows = must(res, "la file de tâches") as { id: string; attempts: number }[];
    if (!rows.length) return null;
    const upd = await db()
      .from("ai_jobs")
      .update({ status: "en_cours", started_at: new Date().toISOString(), attempts: rows[0].attempts + 1 })
      .eq("id", rows[0].id)
      .eq("status", "en_attente")
      .select("*");
    const claimed = must(upd, "la file de tâches") as Job[];
    if (claimed.length) return claimed[0];
  }
  return null;
}

export async function failJob(id: string, error: string): Promise<void> {
  must(await db().from("ai_jobs").update({ status: "erreur", error: error.slice(0, 2000), finished_at: new Date().toISOString() }).eq("id", id), "la file de tâches");
}

export async function retryErrored(ids?: string[]): Promise<number> {
  let q = db().from("ai_jobs").update({ status: "en_attente", error: null, started_at: null }).eq("status", "erreur");
  if (ids?.length) q = q.in("id", ids);
  const res = await q.select("id");
  return (must(res, "la file de tâches") as unknown[]).length;
}

function zodMessage(e: ZodError): string {
  return e.issues.slice(0, 6).map((i) => `${i.path.join(".") || "racine"} : ${i.message}`).join(" ; ");
}

/** Valide puis applique un résultat (poste Claude ou collage manuel). Lève ResultValidationError si invalide. */
export async function submitResult(job: Job, raw: unknown): Promise<unknown> {
  if (JSON.stringify(raw ?? null).length > MAX_RESULT_BYTES) throw new ResultValidationError("Résultat trop volumineux.");
  let stored: unknown;
  try {
    stored = await applyResult(job, raw);
  } catch (e) {
    if (e instanceof ZodError) throw new ResultValidationError("Réponse non conforme au format attendu — " + zodMessage(e));
    if (e instanceof ResultValidationError) throw e;
    if (e instanceof Error && /^(Plan de prospection vide|La réponse)/.test(e.message)) throw new ResultValidationError(e.message);
    throw e;
  }
  must(
    await db().from("ai_jobs").update({ status: "terminee", result: stored, error: null, finished_at: new Date().toISOString() }).eq("id", job.id),
    "la file de tâches",
  );
  return stored;
}

// --- Application des résultats par type ---

export type DocForCheck = { id: string; text: string | null; hash: string; competitor_id: string };

/** Vérifie chaque extrait mot pour mot et nomme l'entreprise ; exclut « non identifié ». (Pur, testable.) */
export function checkMentions(result: unknown, docs: DocForCheck[], competitorName: string) {
  const parsed = extractionSchema.parse(result);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const compNorm = normName(competitorName);
  const rows = [] as { document_id: string; competitor_id: string; company: string; company_norm: string; relation: string; strength: string; quote: string; verified: boolean }[];
  let rejected = 0;
  for (const m of parsed.mentions) {
    const doc = byId.get(m.document_id);
    if (!doc || isUnidentified(m.company) || normName(m.company) === compNorm) { rejected++; continue; }
    const v = verifyQuote(doc.text ?? "", m.quote, m.company);
    rows.push({ document_id: doc.id, competitor_id: doc.competitor_id, company: m.company.trim(), company_norm: normName(m.company), relation: m.relation, strength: m.strength, quote: m.quote.trim(), verified: v.verified });
  }
  return { rows, rejected };
}

async function applyResult(job: Job, raw: unknown): Promise<unknown> {
  switch (job.kind) {
    case "extraire_mentions": {
      const ids = (job.input.data.documents as { id: string }[]).map((d) => d.id);
      const docs = must(await db().from("documents").select("id,text,hash,competitor_id").in("id", ids), "documents") as DocForCheck[];
      const { rows, rejected } = checkMentions(raw, docs, String(job.input.data.concurrent ?? ""));
      must(await db().from("mentions").delete().in("document_id", ids), "mentions");
      if (rows.length) must(await db().from("mentions").insert(rows), "mentions");
      for (const d of docs) await db().from("documents").update({ analyzed_hash: d.hash }).eq("id", d.id);
      await recomputeTargets();
      return { mentions: rows.length, verified: rows.filter((r) => r.verified).length, rejected };
    }
    case "evaluer_entreprise": {
      const parsed = evaluationSchema.parse(raw);
      const targetId = String(job.input.meta?.target_id ?? "");
      const t = must(await db().from("targets").select("id,norms,overlap").eq("id", targetId).maybeSingle(), "cibles") as { id: string; norms: string[]; overlap: "exact" | "approx" | null } | null;
      if (!t) throw new ResultValidationError("Entreprise introuvable (supprimée entre-temps ?).");
      const ms = must(await db().from("mentions").select("relation,strength,verified").in("company_norm", t.norms), "mentions") as MentionLite[];
      const capped = capEvaluation(parsed, ms, t.overlap);
      const update = {
        status: capped.evidence_status,
        sector: capped.sector,
        sub_sector: capped.sub_sector ?? null,
        business_line: capped.business_line ?? null,
        priority: capped.priority,
        score: Math.round(capped.score),
        confidence: capped.confidence,
        summary: capped.summary,
        angle: capped.angle,
        reasoning: capped.reasoning,
        signals: capped.signals,
        actions: capped.actions,
        services: capped.services,
        roles: capped.roles,
        caps: capped.capped,
        eval_hash: String(job.input.meta?.hash ?? ""),
        assessed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      must(await db().from("targets").update(update).eq("id", t.id), "cibles");
      return { ...parsed, ...update };
    }
    case "synthese_concurrent": {
      const parsed = competitorSynthesisSchema.parse(raw);
      const id = String(job.input.meta?.competitor_id ?? "");
      must(
        await db().from("competitors").update({
          insights: { ...parsed, updated_at: new Date().toISOString() },
          insights_hash: String(job.input.meta?.hash ?? ""),
          sectors: parsed.sectors,
          activities: parsed.activities,
          known_clients: parsed.key_clients,
        }).eq("id", id),
        "concurrents",
      );
      return parsed;
    }
    case "plan_prospection": {
      const facts = (job.input.data.faits as unknown[]) ?? [];
      return parsePlan(raw, facts.length);
    }
    case "chat": {
      const parsed = chatSchema.parse(raw);
      const done: string[] = [];
      for (const a of parsed.actions) {
        if (a.type === "add_note") {
          await db().from("notes").insert({ scope: "entreprise", subject: a.subject, subject_norm: normName(a.subject), content: a.content });
          done.push(`Note ajoutée sur « ${a.subject} ».`);
        } else if (a.type === "declare_client") {
          const list = await getManualClients();
          if (!list.some((n) => normName(n) === normName(a.name))) await setSetting("cat_clients", [...list, a.name]);
          done.push(`« ${a.name} » déclaré comme client CAT.`);
        }
      }
      if (parsed.actions.some((a) => a.type === "declare_client")) await recomputeTargets();
      return { ...parsed, executed: done };
    }
  }
}

export async function queueCounts(): Promise<{ en_attente: number; en_cours: number; erreur: number }> {
  const q = async (s: JobStatus) => (await db().from("ai_jobs").select("id", { count: "exact", head: true }).eq("status", s)).count ?? 0;
  const [a, b, c] = await Promise.all([q("en_attente"), q("en_cours"), q("erreur")]);
  return { en_attente: a, en_cours: b, erreur: c };
}

export async function workerState(): Promise<{ connected: boolean; last_seen: string | null; info: unknown }> {
  const { data } = await db().from("worker_status").select("last_seen,info").eq("id", "main").maybeSingle();
  const last = (data as { last_seen: string | null } | null)?.last_seen ?? null;
  return { connected: !!last && Date.now() - new Date(last).getTime() < 90_000, last_seen: last, info: (data as { info: unknown } | null)?.info ?? null };
}

export async function hashOf(v: unknown): Promise<string> {
  return sha256Hex(JSON.stringify(v));
}

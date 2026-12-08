// Schémas zod des résultats de tâches IA. Le contenu renvoyé n'est jamais considéré comme fiable.
import { z } from "zod";
import { SECTORS } from "./segments";
import { CAT_SERVICES } from "./services";

export const JOB_KINDS = ["extraire_mentions", "evaluer_entreprise", "synthese_concurrent", "plan_prospection", "chat"] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export const JOB_STATUSES = ["en_attente", "en_cours", "terminee", "erreur"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

const str = (max: number) => z.string().trim().max(max);

export const extractionSchema = z.object({
  mentions: z
    .array(
      z.object({
        document_id: z.string().min(1).max(64),
        company: str(120).min(1),
        relation: z.enum(["client", "partenaire", "signal_prospect", "autre"]),
        strength: z.enum(["explicite", "implicite"]),
        quote: str(600).min(1),
      }),
    )
    .max(80),
});
export type ExtractionResult = z.infer<typeof extractionSchema>;

export const evaluationSchema = z.object({
  evidence_status: z.enum(["client_confirme", "client_probable", "signal_faible"]),
  sector: z.enum(SECTORS),
  sub_sector: str(80).nullish(),
  business_line: z.enum(["Cargo France", "MOTObyCAT", "Cargo France + MOTObyCAT"]).nullish(),
  priority: z.enum(["haute", "moyenne", "basse"]),
  score: z.number().min(0).max(100),
  confidence: z.number().min(0).max(100),
  summary: str(500),
  angle: str(500),
  reasoning: str(2000),
  signals: z.array(str(240)).max(8),
  actions: z.array(str(240)).max(6),
  services: z.array(z.enum(CAT_SERVICES)).max(6),
  roles: z.array(str(80)).max(6),
});
export type EvaluationResult = z.infer<typeof evaluationSchema>;

export const competitorSynthesisSchema = z.object({
  summary: str(1200),
  sectors: z.array(str(80)).max(10),
  activities: z.array(str(120)).max(12),
  strengths: z.array(str(200)).max(8),
  key_clients: z.array(str(120)).max(20),
  recent_moves: z.array(str(240)).max(8),
  threat_level: z.enum(["eleve", "moyen", "faible"]),
});
export type CompetitorSynthesis = z.infer<typeof competitorSynthesisSchema>;

export const chatSchema = z.object({
  answer: str(6000).min(1),
  actions: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("add_note"), subject: str(160).min(1), content: str(2000).min(1) }),
        z.object({ type: z.literal("declare_client"), name: str(160).min(1) }),
      ]),
    )
    .max(3)
    .default([]),
});
export type ChatResult = z.infer<typeof chatSchema>;

// --- Plan de prospection : parseur tolérant (on coupe au lieu de rejeter) ---

export const PLAN_LIMITS = { linkedin: 300, emailWords: 90, list: 8, text: 600 };

export type ProspectPlan = {
  angle: string;
  services: string[];
  hooks: { text: string; fact: number }[];
  messages: { role: string; linkedin: string; email_subject: string; email: string }[];
  discovery_questions: string[];
  objections: { objection: string; response: string }[];
};

function cut(s: unknown, max: number): string {
  const t = typeof s === "string" ? s.trim() : typeof s === "number" ? String(s) : "";
  if (t.length <= max) return t;
  const sliced = t.slice(0, max - 1);
  const sp = sliced.lastIndexOf(" ");
  return (sp > max * 0.6 ? sliced.slice(0, sp) : sliced).trimEnd() + "…";
}

function cutWords(s: unknown, maxWords: number): string {
  const t = typeof s === "string" ? s.trim() : "";
  const words = t.split(/(\s+)/);
  let count = 0, out = "";
  for (const w of words) {
    if (/\S/.test(w)) count++;
    if (count > maxWords) return out.trimEnd() + "…";
    out += w;
  }
  return out;
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

const planLoose = z.object({}).passthrough();

/** Parseur tolérant : coupe les textes et listes trop longs, ignore les éléments mal formés. */
export function parsePlan(raw: unknown, factCount: number): ProspectPlan {
  const o = planLoose.parse(raw) as Record<string, unknown>;
  const services = arr(o.services)
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter((s): s is string => (CAT_SERVICES as readonly string[]).includes(s))
    .slice(0, 6);
  const hooks = arr(o.hooks)
    .map((h) => {
      const x = (h ?? {}) as Record<string, unknown>;
      const fact = Number(x.fact ?? x.fait ?? x.fact_number);
      return { text: cut(x.text ?? x.texte, 300), fact };
    })
    .filter((h) => h.text && Number.isInteger(h.fact) && h.fact >= 1 && h.fact <= factCount)
    .slice(0, PLAN_LIMITS.list);
  const messages = arr(o.messages)
    .map((m) => {
      const x = (m ?? {}) as Record<string, unknown>;
      return {
        role: cut(x.role ?? x.fonction, 80),
        linkedin: cut(x.linkedin, PLAN_LIMITS.linkedin),
        email_subject: cut(x.email_subject ?? x.subject ?? x.objet, 120),
        email: cutWords(x.email, PLAN_LIMITS.emailWords),
      };
    })
    .filter((m) => m.role && (m.linkedin || m.email))
    .slice(0, 6);
  const discovery_questions = arr(o.discovery_questions ?? o.questions).map((q) => cut(q, 240)).filter(Boolean).slice(0, PLAN_LIMITS.list);
  const objections = arr(o.objections)
    .map((ob) => {
      const x = (ob ?? {}) as Record<string, unknown>;
      return { objection: cut(x.objection, 240), response: cut(x.response ?? x.reponse, 400) };
    })
    .filter((x) => x.objection && x.response)
    .slice(0, 6);
  const angle = cut(o.angle, PLAN_LIMITS.text);
  if (!angle && !messages.length) throw new Error("Plan de prospection vide : ni angle ni message.");
  return { angle, services, hooks, messages, discovery_questions, objections };
}

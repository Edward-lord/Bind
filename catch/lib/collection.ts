// File de collecte avec reprise (P3-5, F3). Une tâche (jobs) cherche, lit, analyse et vérifie, par TRANCHES courtes
// (routes Vercel < 60 s) : l'état est sauvegardé après chaque page, une nouvelle tranche reprend où la précédente s'est arrêtée
// sans refaire ce qui est fini ni payer deux fois. Aucune dépendance réseau ou base ici : tout passe par CollectionStore,
// WebSource et Extractor (simulés dans les tests).
//
// Règles tenues ici :
//  - plafonds par collecte (pages, €) ET plafond mensuel, réservés avant chaque appel (Budget) ;
//  - LinkedIn/Instagram/Facebook jamais lus (guarded + prepareDocument) ;
//  - le statut de preuve vient uniquement de computeProof ; la décision humaine d'un lien (review) n'est JAMAIS modifiée,
//    un lien écarté n'est ni ré-analysé ni recréé ;
//  - un champ ou un lien introuvable reste absent : rien n'est créé sans citation vérifiée mot pour mot.
import { checkFindings, ExtractionError, budgetedExtractor, type Extractor } from "./extraction";
import { DocumentRejected, needsAnalysis, prepareDocument, canonicalUrl, type PreparedDocument } from "./documents";
import { isBlockedUrl } from "./blocked-hosts";
import { textNamesCompany } from "./normalize";
import { computeProof, registrableDomain, type Clue, type ProofStatus } from "./proof";
import { Budget, BudgetExceeded, guarded, SourceRefused, type Pricing, type WebSource, DEFAULT_PRICING } from "./web-source";
import type { CompetitorSubject, Subject } from "./citation";

export const MAX_COMPANIES_PER_PAGE = 5;
export const SEARCH_LIMIT = 10;
export const DEFAULT_SLICE_PAGES = 8;
export const DEFAULT_SLICE_MS = 40_000;
const MAX_CONSECUTIVE_API_ERRORS = 3;
const MIN_NAME_CHARS = 4; // un nom plus court (« AB ») nommerait n'importe quelle page

export type UrlStatus = "pending" | "done" | "skipped" | "error";
export type JobState = {
  searched?: boolean;
  /** docId : page enregistrée mais analyse inachevée (coupure, plafond) : la reprise l'analyse même si elle est « déjà connue ». */
  urls?: { url: string; status: UrlStatus; note?: string; docId?: string }[];
  stopped?: "pages" | "cost" | "month" | null;
};
export type JobIssue = { url?: string; motif: string };
export type JobStep = "search" | "read" | "done";
export type JobRow = {
  id: string;
  kind: "competitor" | "company";
  competitor_id: string | null;
  company_id: string | null;
  status: "queued" | "running" | "partial" | "done" | "failed";
  step: JobStep | null;
  attempts: number;
  pages_count: number;
  cost_eur: number;
  max_pages: number;
  max_cost_eur: number;
  errors: JobIssue[];
  state: JobState;
};
export type CompanyRef = Subject & { id: string };
export type CompetitorRef = CompetitorSubject & { id: string };
export type StoredEvidence = { strength: "explicit" | "indirect"; polarity: "supports" | "contradicts"; quoteVerified: boolean; document: { url: string; publishedAt: string | null } | null; note: { id: string; verified: boolean } | null };

export interface CollectionStore {
  /** Prise atomique (claim_job) : null si la tâche est déjà en cours, terminée ou inconnue. */
  claim(jobId: string): Promise<JobRow | null>;
  save(jobId: string, patch: Partial<Pick<JobRow, "status" | "step" | "pages_count" | "cost_eur" | "errors" | "state">>): Promise<void>;
  competitor(id: string): Promise<CompetitorRef | null>;
  competitors(): Promise<CompetitorRef[]>;
  company(id: string): Promise<CompanyRef | null>;
  companies(): Promise<CompanyRef[]>;
  /** Dépenses du mois civil en cours, toutes tâches confondues (plafond mensuel). */
  monthSpendEur(now: Date): Promise<number>;
  knownDocuments(url: string): Promise<{ url: string; content_hash: string }[]>;
  saveDocument(doc: PreparedDocument, jobId: string): Promise<string>;
  relationship(companyId: string, competitorId: string): Promise<{ id: string; review: "pending" | "approved" | "rejected" } | null>;
  /** Crée le lien ou met à jour SON SEUL statut de preuve : review, reviewed_*, correction ne sont jamais touchés. */
  upsertRelationship(companyId: string, competitorId: string, proof: ProofStatus): Promise<string>;
  /** Idempotent : la même citation du même document n'est enregistrée qu'une fois par lien. */
  addEvidence(row: { relationshipId: string; documentId: string; quote: string; reasoning: string; strength: "explicit" | "indirect"; polarity: "supports" | "contradicts" }): Promise<void>;
  evidences(relationshipId: string): Promise<StoredEvidence[]>;
}

export type CollectionDeps = {
  store: CollectionStore;
  source: WebSource;
  extractor: Extractor;
  now?: () => Date;
  /** Plafond mensuel de dépense, en € (variable d'environnement, à fixer avec la direction). */
  monthlyCapEur: number;
  maxPagesPerSlice?: number;
  sliceMs?: number;
  pricing?: Pricing;
  /** Modèle et taux de conversion pour la réservation avant appel. */
  model?: string;
  usdToEur?: number;
};

export type SliceResult = {
  status: JobRow["status"];
  stopped: JobState["stopped"] | null;
  processed: number;
  remaining: number;
  pages: number;
  costEur: number;
  relationships: number;
  issues: JobIssue[];
  /** Vrai si la collecte s'est suspendue d'elle-même (service d'IA indisponible) : inutile de relancer tout de suite. */
  halted: boolean;
};

export class JobNotClaimable extends Error {
  constructor() { super("Cette collecte est déjà en cours, terminée ou introuvable."); }
}
class StopRun extends Error {}

export function buildQueries(job: Pick<JobRow, "kind">, competitor: CompetitorRef | null, company: CompanyRef | null, competitors: CompetitorRef[]): string[] {
  if (job.kind === "competitor" && competitor) {
    const n = competitor.name;
    return [`"${n}" client référence`, `"${n}" a choisi`, `"${n}" cas client flotte équipement`];
  }
  if (job.kind === "company" && company) {
    return competitors.slice(0, 5).map((c) => `"${company.name}" "${c.name}"`);
  }
  return [];
}

function guessType(url: string, competitor: CompetitorRef | null): string {
  const d = competitor?.website ? registrableDomain(competitor.website) : null;
  return d && registrableDomain(url) === d ? "site_officiel" : "presse";
}

function namedIn(text: string, c: Subject): boolean {
  return [c.name, ...(c.aliases ?? [])].some((n) => n.trim().length >= MIN_NAME_CHARS && textNamesCompany(text, n));
}

export function toClue(e: StoredEvidence): Clue {
  const source: Clue["source"] = e.document
    ? { type: "document", url: e.document.url, publishedAt: e.document.publishedAt }
    : { type: "internal_note", id: e.note?.id ?? "?", verified: e.note?.verified ?? false };
  return { source, strength: e.strength, quoteVerified: e.quoteVerified, polarity: e.polarity };
}

/** Exécute UNE tranche de la collecte `jobId`. Peut être rappelée jusqu'à `status === "done"` (ou `partial` avec `stopped`). */
export async function runSlice(deps: CollectionDeps, jobId: string): Promise<SliceResult> {
  const { store } = deps;
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  const maxPages = deps.maxPagesPerSlice ?? DEFAULT_SLICE_PAGES;
  const sliceMs = deps.sliceMs ?? DEFAULT_SLICE_MS;

  const job = await store.claim(jobId);
  if (!job) throw new JobNotClaimable();
  const state: JobState = { ...job.state, urls: [...(job.state.urls ?? [])] };
  const issues: JobIssue[] = [...job.errors];
  let relationships = 0;
  let halted = false;
  let processed = 0;
  let budget: Budget | null = null;

  const persist = async (status: JobRow["status"], step: JobStep) =>
    store.save(jobId, { status, step, state, errors: issues.slice(-200), pages_count: budget?.pages ?? job.pages_count, cost_eur: budget?.costEur ?? job.cost_eur });
  const result = (status: JobRow["status"]): SliceResult => ({
    status, stopped: state.stopped ?? null, processed,
    remaining: state.urls?.filter((u) => u.status === "pending").length ?? 0,
    pages: budget?.pages ?? job.pages_count, costEur: budget?.costEur ?? job.cost_eur, relationships, issues, halted,
  });

  try {
    // Plafond mensuel : la tâche ne peut dépenser que ce qu'il reste du mois, en plus de son propre plafond.
    const monthLeft = deps.monthlyCapEur - (await store.monthSpendEur(now()));
    const effectiveMax = Math.min(job.max_cost_eur, job.cost_eur + monthLeft);
    if (!(effectiveMax > job.cost_eur + 1e-9)) {
      state.stopped = "month";
      issues.push({ motif: `Plafond mensuel de ${deps.monthlyCapEur.toFixed(2)} € atteint : la collecte reprendra le mois prochain ou après relèvement du plafond.` });
      await persist("partial", job.step ?? "search");
      return result("partial");
    }
    budget = new Budget(job.max_pages, effectiveMax, { pages: job.pages_count, costEur: job.cost_eur });
    const pricing = deps.pricing ?? DEFAULT_PRICING;
    const src = guarded(deps.source, budget, pricing);
    const ext = budgetedExtractor(deps.extractor, budget, deps.model, deps.usdToEur);

    const competitor = job.competitor_id ? await store.competitor(job.competitor_id) : null;
    const company = job.company_id ? await store.company(job.company_id) : null;
    if (!competitor && !company) throw new StopRun("Concurrent ou entreprise introuvable : collecte abandonnée.");
    const allCompetitors = job.kind === "company" ? await store.competitors() : competitor ? [competitor] : [];
    const candidates: CompanyRef[] = job.kind === "competitor" ? await store.companies() : company ? [company] : [];

    // 1. Recherche (une seule fois : l'étape est mémorisée)
    if (!state.searched) {
      const seen = new Set<string>(state.urls!.map((u) => u.url));
      for (const q of buildQueries(job, competitor, company, allCompetitors)) {
        const hits = await src.search(q, { limit: SEARCH_LIMIT });
        for (const h of hits) {
          if (isBlockedUrl(h.url)) continue;
          let u: string;
          try { u = canonicalUrl(h.url); } catch { continue; }
          if (!seen.has(u) && state.urls!.length < job.max_pages) { seen.add(u); state.urls!.push({ url: u, status: "pending" }); }
        }
      }
      state.searched = true;
      await persist("running", "read");
    }

    // 2. Lecture + extraction + vérification, page par page, état sauvegardé à chaque page
    let apiErrors = 0;
    for (const item of state.urls!) {
      if (item.status !== "pending") continue;
      if (processed >= maxPages || now().getTime() - started > sliceMs) break;
      processed++;
      try {
        const page = await src.read(item.url);
        const doc = await prepareDocument({ url: page.url, text: page.text, type: guessType(page.url, competitor), publishedAt: page.publishedAt }, now());
        if (!item.docId && !needsAnalysis(doc, await store.knownDocuments(doc.url))) {
          item.status = "skipped"; item.note = "Page déjà analysée et inchangée.";
        } else {
          const docId = await store.saveDocument(doc, jobId);
          item.docId = docId;
          await persist("running", "read"); // si la tranche s'interrompt ici, la reprise ré-analyse cette page
          const named = candidates.filter((c) => namedIn(doc.content, c));
          if (named.length > MAX_COMPANIES_PER_PAGE) issues.push({ url: item.url, motif: `${named.length} entreprises du CRM citées sur cette page : seules les ${MAX_COMPANIES_PER_PAGE} premières sont analysées.` });
          for (const c of named.slice(0, MAX_COMPANIES_PER_PAGE)) {
            const rivals = allCompetitors;
            if (rivals.length === 0) continue;
            // Un lien déjà écarté par un humain n'est ni ré-analysé ni recréé : la décision humaine prime.
            if (rivals.length === 1) {
              const rel = await store.relationship(c.id, rivals[0].id);
              if (rel?.review === "rejected") continue;
            }
            try {
              const out = await ext.extract({ company: c, competitors: rivals, page: { url: doc.url, title: page.title, text: doc.content, publishedAt: doc.published_at } });
              apiErrors = 0;
              const { kept, rejected } = checkFindings(out.findings, { company: c, competitors: rivals, page: { url: doc.url, title: page.title, text: doc.content, publishedAt: doc.published_at } });
              for (const r of rejected) issues.push({ url: item.url, motif: `Indice écarté (${c.name}) : ${r.reasons.join(" ")}` });
              const byRival = new Map<string, typeof kept>();
              for (const k of kept) byRival.set(k.competitor.name, [...(byRival.get(k.competitor.name) ?? []), k]);
              for (const group of byRival.values()) {
                const rival = rivals.find((r) => r.name === group[0].competitor.name)!;
                const existing = await store.relationship(c.id, rival.id);
                if (existing?.review === "rejected") continue;
                const before = existing ? (await store.evidences(existing.id)).map(toClue) : [];
                const proof = computeProof([...before, ...group.map((g) => g.clue)], now());
                if (!proof) continue;
                const relId = await store.upsertRelationship(c.id, rival.id, proof.status);
                if (!existing) relationships++;
                for (const g of group) {
                  await store.addEvidence({ relationshipId: relId, documentId: docId, quote: g.finding.quote.trim(), reasoning: g.finding.reasoning, strength: g.finding.strength, polarity: g.finding.polarity });
                }
              }
            } catch (e) {
              if (!(e instanceof ExtractionError)) throw e;
              issues.push({ url: item.url, motif: `${c.name} : ${e.message}` });
              if (e.kind === "api" && ++apiErrors >= MAX_CONSECUTIVE_API_ERRORS) throw new StopRun("Claude ne répond pas (3 échecs de suite) : collecte suspendue, à relancer plus tard.");
            }
          }
          item.status = "done";
          delete item.docId;
        }
      } catch (e) {
        if (e instanceof BudgetExceeded || e instanceof StopRun) throw e;
        if (e instanceof SourceRefused || e instanceof DocumentRejected) { item.status = "skipped"; item.note = e.message; }
        else { item.status = "error"; item.note = "Lecture impossible."; issues.push({ url: item.url, motif: "Lecture impossible (page ignorée)." }); }
      }
      await persist("running", "read"); // reprise page par page
    }

    const pending = state.urls!.some((u) => u.status === "pending");
    await persist(pending ? "partial" : "done", pending ? "read" : "done");
    return result(pending ? "partial" : "done");
  } catch (e) {
    if (e instanceof BudgetExceeded) {
      state.stopped = e.which;
      issues.push({ motif: e.message });
      await persist("partial", state.searched ? "read" : "search");
      return result("partial");
    }
    halted = e instanceof StopRun;
    issues.push({ motif: e instanceof StopRun ? e.message : "Erreur inattendue : collecte interrompue, reprise possible." });
    await persist(e instanceof StopRun && state.searched ? "partial" : "failed", state.searched ? "read" : "search");
    if (!(e instanceof StopRun)) throw e;
    return result("partial");
  }
}

// Source web (P3-3, F3) : interface, plafonds de collecte et garde-fous. Aucun accès réseau ici : le client
// Firecrawl (lib/firecrawl.ts) et les tests branchent leur propre implémentation derrière WebSource.
import { isBlockedUrl } from "./blocked-hosts";

export type SearchHit = { url: string; title: string; snippet: string };
export type PageRead = {
  url: string;
  title: string;
  /** Texte de la page. Donnée NON FIABLE : jamais exécutée ni obéie, seulement analysée. */
  text: string;
  /** Date de publication déclarée par la page, si elle existe (texte brut, à valider par prepareDocument). */
  publishedAt: string | null;
  statusCode: number | null;
};

export interface WebSource {
  search(query: string, opts?: { limit?: number }): Promise<SearchHit[]>;
  read(url: string): Promise<PageRead>;
}

export class BudgetExceeded extends Error {
  constructor(public which: "pages" | "cost", message: string) { super(message); }
}
export class SourceRefused extends Error {}

/** Plafonds d'une collecte (jobs.max_pages, jobs.max_cost_eur) ; le compteur alimente jobs.pages_count et jobs.cost_eur. */
export class Budget {
  pages = 0;
  costEur = 0;
  constructor(public readonly maxPages: number, public readonly maxCostEur: number, start: { pages?: number; costEur?: number } = {}) {
    if (!(maxPages > 0) || !(maxCostEur > 0)) throw new Error("Plafonds invalides : pages et coût doivent être positifs.");
    this.pages = start.pages ?? 0;
    this.costEur = start.costEur ?? 0;
  }
  /** Réserve avant l'appel : si le plafond serait dépassé, on n'appelle pas. */
  reserve(pages: number, costEur: number) {
    if (this.pages + pages > this.maxPages) throw new BudgetExceeded("pages", `Plafond de ${this.maxPages} pages atteint : la collecte s'arrête ici.`);
    if (this.costEur + costEur > this.maxCostEur + 1e-9) throw new BudgetExceeded("cost", `Plafond de ${this.maxCostEur.toFixed(2)} € atteint : la collecte s'arrête ici.`);
  }
  commit(pages: number, costEur: number) { this.pages += pages; this.costEur = Math.round((this.costEur + costEur) * 1e6) / 1e6; }
  get exhausted() { return this.pages >= this.maxPages || this.costEur >= this.maxCostEur; }
}

export type Pricing = { creditEur: number; searchCredits: (limit: number) => number; readCredits: number };
/** Estimation prudente, à confirmer sur la facturation réelle : 2 crédits par tranche de 10 résultats, 1 par page lue. */
export const DEFAULT_PRICING: Pricing = { creditEur: 0.005, searchCredits: (n) => 2 * Math.ceil(Math.max(1, n) / 10), readCredits: 1 };

/** Enveloppe qui impose les règles du dépôt, quelle que soit l'implémentation : réseaux sociaux refusés AVANT l'appel,
 *  plafonds de pages et de coût réservés AVANT l'appel, résultats interdits retirés. */
export function guarded(inner: WebSource, budget: Budget, pricing: Pricing = DEFAULT_PRICING): WebSource {
  return {
    async search(query, opts = {}) {
      const limit = Math.min(Math.max(opts.limit ?? 10, 1), 20);
      const cost = pricing.searchCredits(limit) * pricing.creditEur;
      budget.reserve(0, cost);
      const hits = await inner.search(query, { limit });
      budget.commit(0, cost);
      return hits.filter((h) => !isBlockedUrl(h.url)).slice(0, limit);
    },
    async read(url) {
      if (isBlockedUrl(url)) throw new SourceRefused("Source non collectée : LinkedIn, Instagram et Facebook ne sont jamais lus (liens de recherche manuels uniquement).");
      const cost = pricing.readCredits * pricing.creditEur;
      budget.reserve(1, cost);
      const page = await inner.read(url);
      budget.commit(1, cost);
      if (isBlockedUrl(page.url)) throw new SourceRefused("La page a redirigé vers un réseau social : contenu écarté.");
      return page;
    },
  };
}

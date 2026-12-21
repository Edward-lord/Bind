// Client Firecrawl (P3-3) : recherche web et lecture de pages. À utiliser derrière `guarded()` (lib/web-source.ts).
// ⚠ Non vérifié contre le service réel (réseau fermé en développement) : le format de réponse est lu de façon
// tolérante (v1 et v2) et les essais réels sont à faire avec une clé de test avant tout usage.
import { isBlockedUrl } from "./blocked-hosts";
import type { PageRead, SearchHit, WebSource } from "./web-source";
import { SourceRefused } from "./web-source";

const BASE = "https://api.firecrawl.dev/v2";
// Exclut les réseaux sociaux dès la requête (économie de crédits) ; le filtrage de sortie reste obligatoire.
const EXCLUDE = " -site:linkedin.com -site:instagram.com -site:facebook.com";

export class FirecrawlError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type FirecrawlOptions = { apiKey: string; fetch?: FetchLike; baseUrl?: string; timeoutMs?: number; retries?: number; sleep?: (ms: number) => Promise<void> };

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function firecrawlSource(o: FirecrawlOptions): WebSource {
  if (!o.apiKey) throw new FirecrawlError("Clé Firecrawl manquante : renseignez FIRECRAWL_API_KEY.");
  const doFetch: FetchLike = o.fetch ?? ((u, i) => fetch(u, i) as ReturnType<FetchLike>);
  const base = o.baseUrl ?? BASE;
  const retries = o.retries ?? 2;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));

  async function call(path: string, body: unknown): Promise<Record<string, unknown>> {
    let last: FirecrawlError | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 60_000);
      try {
        const res = await doFetch(`${base}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${o.apiKey}` },
          body: JSON.stringify(body),
          signal: ctl.signal,
        });
        if (res.status === 401 || res.status === 403) throw new FirecrawlError("Firecrawl a refusé la clé : vérifiez FIRECRAWL_API_KEY.", res.status);
        if (res.status === 402) throw new FirecrawlError("Crédits Firecrawl épuisés : rechargez le compte.", 402);
        if (res.status === 429 || res.status >= 500) { last = new FirecrawlError(`Firecrawl indisponible (code ${res.status}).`, res.status); }
        else if (!res.ok) throw new FirecrawlError(`Firecrawl a refusé la requête (code ${res.status}).`, res.status);
        else {
          const json = asRecord(await res.json());
          if (json.success === false) throw new FirecrawlError(`Firecrawl a signalé une erreur : ${str(json.error).slice(0, 200) || "inconnue"}.`);
          return json;
        }
      } catch (e) {
        if (e instanceof FirecrawlError && !(e.status === 429 || (e.status ?? 0) >= 500)) throw e;
        if (e instanceof FirecrawlError) last = e;
        else last = new FirecrawlError(e instanceof Error && e.name === "AbortError" ? "Firecrawl n'a pas répondu à temps." : "Connexion à Firecrawl impossible.");
      } finally { clearTimeout(timer); }
      if (attempt < retries) await sleep(500 * 2 ** attempt);
    }
    throw last ?? new FirecrawlError("Échec de l'appel à Firecrawl.");
  }

  return {
    async search(query, opts = {}): Promise<SearchHit[]> {
      const json = await call("/search", { query: query + EXCLUDE, limit: opts.limit ?? 10, country: "FR" });
      const data = json.data;
      const items = Array.isArray(data) ? data : Array.isArray(asRecord(data).web) ? (asRecord(data).web as unknown[]) : [];
      return items.flatMap((it) => {
        const r = asRecord(it);
        const url = str(r.url) || str(asRecord(r.metadata).sourceURL);
        if (!url || isBlockedUrl(url)) return [];
        return [{ url, title: str(r.title) || str(asRecord(r.metadata).title), snippet: str(r.description) || str(r.snippet) }];
      });
    },
    async read(url): Promise<PageRead> {
      if (isBlockedUrl(url)) throw new SourceRefused("Source non collectée : LinkedIn, Instagram et Facebook ne sont jamais lus.");
      const json = await call("/scrape", { url, formats: ["markdown"], onlyMainContent: true });
      const d = asRecord(json.data);
      const meta = asRecord(d.metadata);
      const status = typeof meta.statusCode === "number" ? meta.statusCode : null;
      if (status !== null && status >= 400) throw new FirecrawlError(`La page a répondu avec le code ${status}.`, status);
      return {
        url: str(meta.sourceURL) || str(meta.url) || url,
        title: str(meta.title),
        text: str(d.markdown),
        publishedAt: str(meta.publishedTime) || str(meta["article:published_time"]) || str(meta.modifiedTime) || null,
        statusCode: status,
      };
    },
  };
}

/** Construit le client à partir de FIRECRAWL_API_KEY (lu par l'appelant, jamais journalisé). */
export function firecrawlFromKey(apiKey: string | undefined): WebSource {
  return firecrawlSource({ apiKey: apiKey ?? "" });
}

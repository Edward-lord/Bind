import { describe, expect, it, vi } from "vitest";
import { firecrawlSource, FirecrawlError } from "../lib/firecrawl";
import { Budget, BudgetExceeded, guarded, SourceRefused, type PageRead, type WebSource } from "../lib/web-source";

// Aucune requête réseau : tout est simulé. Données fictives.
const page = (url: string, text = "Texte de la page fictive."): PageRead => ({ url, title: "Titre", text, publishedAt: null, statusCode: 200 });
function fake(over: Partial<WebSource> = {}) {
  const calls = { search: [] as string[], read: [] as string[] };
  const src: WebSource = {
    async search(q) { calls.search.push(q); return [{ url: "https://a.fr/x", title: "A", snippet: "" }, { url: "https://www.linkedin.com/company/x", title: "L", snippet: "" }, { url: "https://fr.facebook.com/p", title: "F", snippet: "" }]; },
    async read(u) { calls.read.push(u); return page(u); },
    ...over,
  };
  return { src, calls };
}
const PRICING = { creditEur: 0.01, searchCredits: () => 2, readCredits: 1 };

describe("garde-fous de la source web", () => {
  it("refuse LinkedIn, Instagram et Facebook AVANT tout appel", async () => {
    const { src, calls } = fake();
    const g = guarded(src, new Budget(10, 5));
    for (const u of ["https://www.linkedin.com/in/x", "https://instagram.com/x", "https://m.facebook.com/x", "linkedin.com/x"]) {
      await expect(g.read(u), u).rejects.toThrow(SourceRefused);
    }
    expect(calls.read).toEqual([]);
  });
  it("retire des résultats de recherche les réseaux sociaux", async () => {
    const g = guarded(fake().src, new Budget(10, 5));
    expect((await g.search("x")).map((h) => h.url)).toEqual(["https://a.fr/x"]);
  });
  it("écarte une page qui a redirigé vers un réseau social", async () => {
    const { src } = fake({ async read() { return page("https://www.linkedin.com/login"); } });
    await expect(guarded(src, new Budget(10, 5)).read("https://a.fr/x")).rejects.toThrow(/redirigé/);
  });
  it("plafond de pages : la lecture suivante n'est jamais appelée", async () => {
    const { src, calls } = fake();
    const b = new Budget(3, 100);
    const g = guarded(src, b, PRICING);
    for (let i = 0; i < 3; i++) await g.read(`https://a.fr/${i}`);
    await expect(g.read("https://a.fr/3")).rejects.toThrow(BudgetExceeded);
    expect(calls.read).toHaveLength(3);
    expect(b.pages).toBe(3);
    expect(b.exhausted).toBe(true);
  });
  it("plafond de coût : arrêt avant de dépasser, recherches comprises", async () => {
    const { src, calls } = fake();
    const b = new Budget(100, 0.05); // 5 centimes
    const g = guarded(src, b, PRICING); // recherche 0,02 €, lecture 0,01 €
    await g.search("a");
    await g.search("b");
    await g.read("https://a.fr/1");
    await expect(g.read("https://a.fr/2")).rejects.toMatchObject({ which: "cost" });
    expect(calls.read).toHaveLength(1);
    expect(b.costEur).toBeCloseTo(0.05, 6);
  });
  it("un appel qui échoue ne consomme pas le budget", async () => {
    const b = new Budget(5, 5);
    const g = guarded(fake({ async read() { throw new Error("panne"); } }).src, b, PRICING);
    await expect(g.read("https://a.fr/1")).rejects.toThrow("panne");
    expect(b.pages).toBe(0);
    expect(b.costEur).toBe(0);
  });
  it("reprise : le compteur repart de l'état enregistré", () => {
    const b = new Budget(100, 5, { pages: 98, costEur: 4.99 });
    expect(() => b.reserve(3, 0)).toThrow(BudgetExceeded);
    expect(() => b.reserve(1, 0.02)).toThrow(BudgetExceeded);
    expect(() => b.reserve(1, 0.01)).not.toThrow();
  });
  it("refuse des plafonds invalides", () => {
    expect(() => new Budget(0, 5)).toThrow();
    expect(() => new Budget(10, -1)).toThrow();
  });
});

describe("client Firecrawl (réponses simulées)", () => {
  const resp = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const make = (responses: ReturnType<typeof resp>[], over: { fetch?: ReturnType<typeof vi.fn> } = {}) => {
    const fetch = over.fetch ?? vi.fn();
    if (!over.fetch) for (const r of responses) fetch.mockResolvedValueOnce(r);
    return { fetch, src: firecrawlSource({ apiKey: "cle-de-test", fetch: fetch as never, sleep: async () => {} }) };
  };

  it("envoie la clé en en-tête, exclut les réseaux sociaux dans la requête", async () => {
    const { fetch, src } = make([resp(200, { success: true, data: [] })]);
    await src.search("clients de Concurrent Fictif", { limit: 5 });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.firecrawl.dev/v2/search");
    expect(init.headers.authorization).toBe("Bearer cle-de-test");
    const body = JSON.parse(init.body);
    expect(body.query).toContain("-site:linkedin.com");
    expect(body.query).toContain("-site:facebook.com");
    expect(body.query).toContain("-site:instagram.com");
    expect(body.limit).toBe(5);
  });
  it("lit les deux formes de réponse de recherche et filtre les réseaux sociaux", async () => {
    const items = [{ url: "https://a.fr/x", title: "A", description: "d" }, { url: "https://linkedin.com/x", title: "L" }];
    for (const data of [items, { web: items }]) {
      const { src } = make([resp(200, { success: true, data })]);
      expect(await src.search("q")).toEqual([{ url: "https://a.fr/x", title: "A", snippet: "d" }]);
    }
  });
  it("lit une page : texte, titre, date, adresse finale", async () => {
    const { src } = make([resp(200, { success: true, data: { markdown: "Contenu", metadata: { title: "T", sourceURL: "https://a.fr/p", publishedTime: "2026-03-04", statusCode: 200 } } })]);
    expect(await src.read("https://a.fr/p")).toEqual({ url: "https://a.fr/p", title: "T", text: "Contenu", publishedAt: "2026-03-04", statusCode: 200 });
  });
  it("ne contacte jamais Firecrawl pour un réseau social", async () => {
    const { fetch, src } = make([]);
    await expect(src.read("https://www.linkedin.com/in/x")).rejects.toThrow(SourceRefused);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("une page en erreur 404 est signalée", async () => {
    const { src } = make([resp(200, { success: true, data: { markdown: "", metadata: { statusCode: 404 } } })]);
    await expect(src.read("https://a.fr/x")).rejects.toThrow(/404/);
  });
  it("réessaie après 429 puis réussit ; abandonne après les essais", async () => {
    const ok = make([resp(429, {}), resp(503, {}), resp(200, { success: true, data: [] })]);
    expect(await ok.src.search("q")).toEqual([]);
    expect(ok.fetch).toHaveBeenCalledTimes(3);
    const ko = make([resp(500, {}), resp(500, {}), resp(500, {})]);
    await expect(ko.src.search("q")).rejects.toThrow(/indisponible/);
    expect(ko.fetch).toHaveBeenCalledTimes(3);
  });
  it("ne réessaie pas après une clé refusée ou des crédits épuisés, sans jamais citer la clé", async () => {
    for (const [status, re] of [[401, /clé/], [402, /rédits/]] as const) {
      const { fetch, src } = make([resp(status, {})]);
      const err = await src.search("q").catch((e) => e);
      expect(err).toBeInstanceOf(FirecrawlError);
      expect(err.message).toMatch(re);
      expect(err.message).not.toContain("cle-de-test");
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });
  it("une panne réseau donne un message clair sans détail sensible", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED Bearer cle-de-test"));
    const { src } = make([], { fetch });
    const err = await src.search("q").catch((e) => e);
    expect(err.message).toBe("Connexion à Firecrawl impossible.");
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("refuse de démarrer sans clé", () => {
    expect(() => firecrawlSource({ apiKey: "" })).toThrow(/FIRECRAWL_API_KEY/);
  });
});

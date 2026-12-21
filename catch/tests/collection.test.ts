import { describe, expect, it } from "vitest";
import { runSlice, JobNotClaimable, type CollectionDeps, type CollectionStore, type CompanyRef, type CompetitorRef, type JobRow, type StoredEvidence } from "../lib/collection";
import { ExtractionError, type Extractor, type ExtractionResult, type RawFinding } from "../lib/extraction";
import type { PageRead, WebSource } from "../lib/web-source";

// Tout est simulé (aucun réseau, aucune base). Données fictives.
const NOW = new Date("2026-12-21T10:00:00Z");
const ZORBEX: CompetitorRef = { id: "k1", name: "Zorbex", website: "https://www.zorbex.example" };
const EXEMPLIA: CompanyRef = { id: "c1", name: "Exemplia Industrie" };
const AUTRE: CompanyRef = { id: "c2", name: "Autrelia Transports" };
const PRICING = { creditEur: 0.001, searchCredits: () => 1, readCredits: 1 };

const textFor = (co: string) => `Références. ${co} a choisi les motos Zorbex pour équiper sa flotte de livraison depuis 2025. Texte de page fictive.`;
const findingFor = (co: string): RawFinding => ({
  company: co, competitor: "Zorbex", quote: `${co} a choisi les motos Zorbex pour équiper sa flotte de livraison depuis 2025.`,
  reasoning: "La page dit que l'entreprise a choisi Zorbex.", strength: "explicit", polarity: "supports",
});

function memStore(over: { job?: Partial<JobRow>; monthSpend?: number; companies?: CompanyRef[]; relationships?: { company: string; review: "pending" | "approved" | "rejected"; proof?: string }[] } = {}) {
  const job: JobRow = { id: "j1", kind: "competitor", competitor_id: "k1", company_id: null, status: "queued", step: null, attempts: 0, pages_count: 0, cost_eur: 0, max_pages: 50, max_cost_eur: 5, errors: [], state: {}, ...over.job };
  const docs: { id: string; url: string; content_hash: string }[] = [];
  const rels: { id: string; company: string; competitor: string; proof: string; review: string }[] = (over.relationships ?? []).map((r, i) => ({ id: `r${i}`, company: r.company, competitor: "k1", proof: r.proof ?? "weak", review: r.review }));
  const evid: { rel: string; doc: string; quote: string; strength: "explicit" | "indirect"; polarity: "supports" | "contradicts" }[] = [];
  const docUrl = new Map<string, string>();
  const saves: unknown[] = [];
  const store: CollectionStore = {
    async claim() {
      if (job.status === "running" || job.status === "done") return null;
      job.status = "running"; job.attempts++;
      return structuredClone(job);
    },
    async save(_id, patch) { Object.assign(job, structuredClone(patch)); saves.push(structuredClone(patch)); },
    async competitor() { return ZORBEX; },
    async competitors() { return [ZORBEX]; },
    async company(id) { return [EXEMPLIA, AUTRE].find((c) => c.id === id) ?? null; },
    async companies() { return over.companies ?? [EXEMPLIA, AUTRE]; },
    async monthSpendEur() { return over.monthSpend ?? 0; },
    async knownDocuments(url) { return docs.filter((d) => d.url === url); },
    async saveDocument(doc) {
      const f = docs.find((d) => d.url === doc.url && d.content_hash === doc.content_hash);
      if (f) return f.id;
      const id = `d${docs.length + 1}`; docs.push({ id, url: doc.url, content_hash: doc.content_hash }); docUrl.set(id, doc.url); return id;
    },
    async relationship(co, cp) { const r = rels.find((x) => x.company === co && x.competitor === cp); return r ? { id: r.id, review: r.review as "pending" } : null; },
    async upsertRelationship(co, cp, proof) {
      const r = rels.find((x) => x.company === co && x.competitor === cp);
      if (r) { r.proof = proof; return r.id; }
      const id = `r${rels.length}`; rels.push({ id, company: co, competitor: cp, proof, review: "pending" }); return id;
    },
    async addEvidence(e) {
      if (evid.some((x) => x.rel === e.relationshipId && x.doc === e.documentId && x.quote === e.quote)) return;
      evid.push({ rel: e.relationshipId, doc: e.documentId, quote: e.quote, strength: e.strength, polarity: e.polarity });
    },
    async evidences(relId): Promise<StoredEvidence[]> {
      return evid.filter((x) => x.rel === relId).map((x) => ({ strength: x.strength, polarity: x.polarity, quoteVerified: true, document: { url: docUrl.get(x.doc)!, publishedAt: "2026-06-01" }, note: null }));
    },
  };
  return { store, job, docs, rels, evid, saves };
}

function source(pages: Record<string, string>, hits?: string[]) {
  const log = { searches: 0, reads: [] as string[] };
  const src: WebSource = {
    async search() { log.searches++; return (hits ?? Object.keys(pages)).map((url) => ({ url, title: "t", snippet: "" })); },
    async read(url): Promise<PageRead> {
      log.reads.push(url);
      if (!(url in pages)) throw new Error("introuvable");
      return { url, title: "Titre", text: pages[url], publishedAt: "2026-06-01", statusCode: 200 };
    },
  };
  return { src, log };
}

function extractor(fn?: (company: string) => RawFinding[] | Error) {
  const calls: string[] = [];
  const ex: Extractor = {
    async extract(req): Promise<ExtractionResult> {
      calls.push(req.company.name);
      const r = fn ? fn(req.company.name) : [findingFor(req.company.name)];
      if (r instanceof Error) throw r;
      return { findings: r, usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0 }, costEur: 0.01 };
    },
  };
  return { ex, calls };
}

const deps = (s: CollectionStore, src: WebSource, ex: Extractor, over: Partial<CollectionDeps> = {}): CollectionDeps =>
  ({ store: s, source: src, extractor: ex, now: () => NOW, monthlyCapEur: 100, pricing: PRICING, ...over });

const PAGES = {
  "https://presse.example/a": textFor("Exemplia Industrie"),
  "https://presse.example/b": textFor("Autrelia Transports"),
  "https://presse.example/c": "Page sans aucune entreprise du CRM, simplement un texte fictif assez long pour être analysé.",
};

describe("collecte : de la recherche au lien", () => {
  it("crée les liens avec un statut calculé par le serveur et des citations vérifiées", async () => {
    const m = memStore(); const { src } = source(PAGES); const { ex, calls } = extractor();
    const r = await runSlice(deps(m.store, src, ex), "j1");
    expect(r.status).toBe("done");
    expect(r.relationships).toBe(2);
    expect(calls.sort()).toEqual(["Autrelia Transports", "Exemplia Industrie"]); // la page 3 ne nomme personne : aucun appel
    expect(m.rels.map((x) => x.proof)).toEqual(["confirmed", "confirmed"]);
    expect(m.rels.every((x) => x.review === "pending")).toBe(true);
    expect(m.evid).toHaveLength(2);
    expect(m.job.state.urls?.every((u) => u.status === "done")).toBe(true);
    expect(m.job.pages_count).toBe(3);
    expect(m.job.cost_eur).toBeGreaterThan(0);
  });

  it("ne lit jamais LinkedIn, Instagram, Facebook, même renvoyés par la recherche", async () => {
    const m = memStore(); const { src, log } = source(PAGES, [...Object.keys(PAGES), "https://www.linkedin.com/company/x", "https://fr.facebook.com/p", "https://instagram.com/q"]);
    await runSlice(deps(m.store, src, extractor().ex), "j1");
    expect(log.reads.some((u) => /linkedin|facebook|instagram/.test(u))).toBe(false);
  });

  it("n'invente rien : citation non retrouvée, refus ou JSON invalide ne créent aucun lien", async () => {
    for (const make of [
      () => [{ ...findingFor("Exemplia Industrie"), quote: "Exemplia Industrie est cliente confirmée de Zorbex depuis toujours." }],
      () => new ExtractionError("refusal", "Claude a refusé d'analyser cette page."),
      () => new ExtractionError("invalid", "Réponse de Claude illisible (JSON invalide)."),
    ]) {
      const m = memStore({ companies: [EXEMPLIA] }); const { src } = source({ "https://presse.example/a": PAGES["https://presse.example/a"] });
      const r = await runSlice(deps(m.store, src, extractor(make).ex), "j1");
      expect(r.status).toBe("done");
      expect(m.rels).toHaveLength(0);
      expect(m.evid).toHaveLength(0);
      expect(r.issues.length).toBeGreaterThan(0);
    }
  });
});

describe("collecte : reprise", () => {
  it("reprend par tranches sans relire ni ré-analyser ce qui est fini", async () => {
    const m = memStore(); const { src, log } = source(PAGES); const { ex, calls } = extractor();
    const d = deps(m.store, src, ex, { maxPagesPerSlice: 1 });
    const s1 = await runSlice(d, "j1");
    expect([s1.status, s1.processed, s1.remaining]).toEqual(["partial", 1, 2]);
    expect(log.searches).toBe(3);
    const s2 = await runSlice(d, "j1");
    expect([s2.status, s2.remaining]).toEqual(["partial", 1]);
    const s3 = await runSlice(d, "j1");
    expect(s3.status).toBe("done");
    expect(log.searches).toBe(3); // recherche faite une seule fois
    expect([...log.reads].sort()).toEqual(Object.keys(PAGES).sort()); // chaque page lue une seule fois
    expect(calls).toHaveLength(2);
    expect(m.evid).toHaveLength(2);
    expect(m.job.attempts).toBe(3);
  });

  it("une collecte déjà en cours ou terminée ne peut pas être prise une seconde fois", async () => {
    const m = memStore({ job: { status: "running" } });
    await expect(runSlice(deps(m.store, source(PAGES).src, extractor().ex), "j1")).rejects.toThrow(JobNotClaimable);
    const done = memStore({ job: { status: "done" } });
    await expect(runSlice(deps(done.store, source(PAGES).src, extractor().ex), "j1")).rejects.toThrow(JobNotClaimable);
  });

  it("une nouvelle collecte ne ré-analyse pas une page inchangée (aucun coût d'IA)", async () => {
    const m = memStore({ companies: [EXEMPLIA] }); const one = { "https://presse.example/a": PAGES["https://presse.example/a"] };
    const e1 = extractor();
    await runSlice(deps(m.store, source(one).src, e1.ex), "j1");
    expect(e1.calls).toHaveLength(1);
    m.job.status = "queued"; m.job.state = {}; m.job.pages_count = 0;
    const e2 = extractor();
    const r = await runSlice(deps(m.store, source(one).src, e2.ex), "j1");
    expect(e2.calls).toHaveLength(0);
    expect(r.status).toBe("done");
    expect(m.evid).toHaveLength(1);
  });

  it("une analyse interrompue par un plafond est refaite à la reprise, pas sautée", async () => {
    const one = { "https://presse.example/a": PAGES["https://presse.example/a"] };
    const m = memStore({ companies: [EXEMPLIA], job: { max_cost_eur: 0.02 } }); // trop juste pour réserver l'appel Claude
    const e = extractor();
    const r1 = await runSlice(deps(m.store, source(one).src, e.ex), "j1");
    expect([r1.status, r1.stopped]).toEqual(["partial", "cost"]);
    expect(e.calls).toHaveLength(0);
    expect(m.docs).toHaveLength(1); // page enregistrée mais non analysée
    m.job.max_cost_eur = 5; m.job.status = "partial";
    const r2 = await runSlice(deps(m.store, source(one).src, e.ex), "j1");
    expect(r2.status).toBe("done");
    expect(e.calls).toEqual(["Exemplia Industrie"]);
    expect(m.rels).toHaveLength(1);
  });
});

describe("collecte : plafonds", () => {
  it("s'arrête sur le plafond de pages sans le dépasser", async () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 6; i++) many[`https://presse.example/p${i}`] = textFor("Exemplia Industrie") + ` variante ${i}`;
    const m = memStore({ companies: [EXEMPLIA], job: { max_pages: 3 } });
    const r = await runSlice(deps(m.store, source(many).src, extractor().ex), "j1");
    expect(r.pages).toBeLessThanOrEqual(3);
    expect(m.job.state.urls).toHaveLength(3); // jamais plus d'adresses que de pages autorisées
    expect(m.job.pages_count).toBeLessThanOrEqual(m.job.max_pages);
  });

  it("le plafond mensuel interdit toute dépense : aucun appel externe", async () => {
    const m = memStore({ monthSpend: 100 }); const { src, log } = source(PAGES); const e = extractor();
    const r = await runSlice(deps(m.store, src, e.ex, { monthlyCapEur: 100 }), "j1");
    expect([r.status, r.stopped]).toEqual(["partial", "month"]);
    expect(log.searches + log.reads.length).toBe(0);
    expect(e.calls).toHaveLength(0);
    expect(r.issues.at(-1)?.motif).toMatch(/mensuel/);
  });

  it("le reste du mois borne la tâche même si son plafond propre est plus haut", async () => {
    const m = memStore({ monthSpend: 99.97, job: { max_cost_eur: 5 } });
    const r = await runSlice(deps(m.store, source(PAGES).src, extractor().ex, { monthlyCapEur: 100 }), "j1");
    expect(r.costEur).toBeLessThanOrEqual(0.03 + 1e-9);
  });

  it("trois échecs consécutifs de l'API suspendent la collecte sans rien perdre", async () => {
    const m = memStore(); const e = extractor(() => new ExtractionError("api", "Appel à Claude impossible (HTTP 529)."));
    const many: Record<string, string> = {};
    for (let i = 0; i < 6; i++) many[`https://presse.example/q${i}`] = textFor("Exemplia Industrie") + ` n${i}`;
    const r = await runSlice(deps(m.store, source(many).src, e.ex), "j1");
    expect(r.status).toBe("partial");
    expect(r.issues.at(-1)?.motif).toMatch(/3 échecs/);
    expect(m.job.state.urls?.some((u) => u.status === "pending")).toBe(true);
  });
});

describe("collecte : décisions humaines", () => {
  it("un lien écarté n'est ni ré-analysé, ni recréé, ni modifié", async () => {
    const m = memStore({ companies: [EXEMPLIA], relationships: [{ company: "c1", review: "rejected", proof: "weak" }] });
    const e = extractor();
    const r = await runSlice(deps(m.store, source({ "https://presse.example/a": PAGES["https://presse.example/a"] }).src, e.ex), "j1");
    expect(e.calls).toHaveLength(0);
    expect(m.rels).toHaveLength(1);
    expect(m.rels[0]).toMatchObject({ review: "rejected", proof: "weak" });
    expect(m.evid).toHaveLength(0);
    expect(r.relationships).toBe(0);
  });

  it("un lien validé garde sa décision quand une nouvelle source fait évoluer sa preuve", async () => {
    const m = memStore({ companies: [EXEMPLIA], relationships: [{ company: "c1", review: "approved", proof: "weak" }] });
    await runSlice(deps(m.store, source({ "https://presse.example/a": PAGES["https://presse.example/a"] }).src, extractor().ex), "j1");
    expect(m.rels).toHaveLength(1);
    expect(m.rels[0]).toMatchObject({ review: "approved", proof: "confirmed" });
  });

  it("deux pages du même domaine ne comptent pas comme deux sources indépendantes", async () => {
    const pages = {
      "https://presse.example/a": textFor("Exemplia Industrie").replace("depuis 2025", "depuis 2025 dans l'ouest"),
      "https://presse.example/b": textFor("Exemplia Industrie").replace("depuis 2025", "depuis 2025 dans le nord"),
    };
    const ind = (c: string): RawFinding => ({ ...findingFor(c), strength: "indirect" });
    const m = memStore({ companies: [EXEMPLIA] });
    // citation exacte présente dans les deux pages (la phrase est identique hors suffixe) : un seul domaine
    await runSlice(deps(m.store, source(pages).src, extractor((c) => [{ ...ind(c), quote: "Exemplia Industrie a choisi les motos Zorbex pour équiper sa flotte de livraison" }]).ex), "j1");
    expect(m.evid).toHaveLength(2);
    expect(m.rels[0].proof).toBe("weak"); // 2 indices indirects, 1 seul domaine : pas « probable »
  });
});

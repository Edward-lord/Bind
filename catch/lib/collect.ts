// Collecte sans IA, découpée en petites tâches (chaque appel serveur < 60 s) pilotées par le navigateur.
import "server-only";
import { db, must } from "./db";
import { env } from "./env";
import { safeFetch, htmlToText, decodeEntities } from "./fetcher";
import { frError } from "./fetcher-text";
import { fetchNews, type NewsItem } from "./rss";
import { sha256Hex } from "./crypto";
import { textNamesCompany } from "./normalize";
import { PRESS_SITES, MORE_PRESS } from "./secteur";

export type CollectTask = { type: "site" | "news" | "boamp" | "ted" | "web"; label: string; param: string };
export type Competitor = { id: string; name: string; website: string | null };
export type DocInput = { source: string; url: string; title: string; text: string; published_at: string | null };

const PAGE_HINT = /(actualit|news|presse|press|communiqu|reference|r[ée]f[ée]rence|client|cas-client|case-stud|temoignage|success|blog|partenaire|contrat|automo|vehicul|moto|secteur|industr)/i;
const SKIP = /\.(pdf|jpe?g|png|gif|svg|zip|mp4|docx?|xlsx?)(\?|$)|\/(tag|author|page\/\d+|wp-content|cdn-cgi)\//i;

async function sitemapUrls(site: string): Promise<string[]> {
  const base = new URL(site.startsWith("http") ? site : `https://${site}`);
  const candidates = [`${base.origin}/sitemap.xml`, `${base.origin}/sitemap_index.xml`, `${base.origin}/fr/sitemap.xml`];
  try {
    const robots = await safeFetch(`${base.origin}/robots.txt`, { checkRobots: false, timeoutMs: 5000, maxBytes: 100_000 });
    for (const m of robots.text.matchAll(/^sitemap:\s*(\S+)/gim)) candidates.unshift(m[1]);
  } catch { /* pas de robots.txt */ }
  const urls = new Set<string>();
  const queue = [...new Set(candidates)].slice(0, 4);
  let fetched = 0;
  while (queue.length && fetched < 6 && urls.size < 3000) {
    const sm = queue.shift()!;
    fetched++;
    try {
      const r = await safeFetch(sm, { timeoutMs: 8000, maxBytes: 3_000_000, accept: "application/xml,text/xml" });
      const locs = [...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]));
      for (const l of locs) {
        if (/\.xml(\.gz)?$/i.test(l)) { if (queue.length < 8 && /(post|page|news|actu|press|fr)/i.test(l)) queue.push(l); }
        else urls.add(l);
      }
    } catch { /* sitemap absent */ }
  }
  return [...urls].filter((u) => {
    try { return new URL(u).hostname.endsWith(base.hostname.replace(/^www\./, "")) && !SKIP.test(u); } catch { return false; }
  });
}

/** Plan de collecte d'un concurrent : liste de tâches à exécuter une par une. */
export async function planCollect(c: Competitor): Promise<CollectTask[]> {
  const tasks: CollectTask[] = [];
  if (c.website) {
    let pages: string[] = [];
    try { pages = await sitemapUrls(c.website); } catch { pages = []; }
    const fr = pages.filter((u) => !/\/(en|de|es|it|nl|pl|pt|zh|ja)(\/|$)/i.test(new URL(u).pathname));
    const picked = (fr.length ? fr : pages).filter((u) => PAGE_HINT.test(u)).slice(0, 36);
    if (!picked.length) picked.push(c.website.startsWith("http") ? c.website : `https://${c.website}`);
    for (let i = 0; i < picked.length; i += 6) tasks.push({ type: "site", label: `Site — pages ${i + 1} à ${Math.min(i + 6, picked.length)}`, param: JSON.stringify(picked.slice(i, i + 6)) });
  }
  const n = `"${c.name}"`;
  const news: [string, string][] = [
    ["Actualités — clients et contrats", `${n} (client OR contrat OR "pour le compte de" OR remporte OR choisit) logistique`],
    ["Actualités — automobile et véhicules", `${n} (automobile OR constructeur OR véhicules OR concession OR moto)`],
    ["Presse sectorielle (Auto Infos, Journal de l'Automobile, FAQ Logistique…)", `${n} (${PRESS_SITES.map((s) => `site:${s}`).join(" OR ")})`],
    ["Presse logistique (L'Antenne, Voxlog…)", `${n} (${MORE_PRESS.slice(0, 4).map((s) => `site:${s}`).join(" OR ")} OR site:voxlog.fr)`],
    ["Offres d'emploi et recrutements", `${n} (recrute OR recrutement OR "offre d'emploi" OR embauche)`],
    ["Salons (Equip Auto, SITL, Solutrans, Salon de la Moto…)", `${n} ("Equip Auto" OR SITL OR Solutrans OR "Salon de la Moto" OR "Bol d'Or" OR "Coupe Igol")`],
  ];
  for (const [label, q] of news) tasks.push({ type: "news", label, param: q });
  tasks.push({ type: "boamp", label: "Appels d'offres — BOAMP", param: c.name });
  tasks.push({ type: "ted", label: "Appels d'offres — TED (France)", param: c.name });
  if (env("BRAVE_API_KEY")) {
    const web: [string, string][] = [
      ["LinkedIn (extraits du moteur de recherche)", `site:linkedin.com ${n} (client OR contrat OR partenariat OR "nouveau site")`],
      ["Offres d'emploi (France Travail, Indeed, APEC, HelloWork, WTTJ, Michael Page)", `${n} (site:francetravail.fr OR site:indeed.fr OR site:apec.fr OR site:hellowork.com OR site:welcometothejungle.com OR site:michaelpage.fr)`],
      ["Marchés publics (PLACE et plateformes)", `${n} (site:marches-publics.gouv.fr OR site:francemarches.com OR site:marchesonline.com)`],
      ["Références clients", `${n} logistique client France référence`],
    ];
    for (const [label, q] of web) tasks.push({ type: "web", label, param: q });
  }
  return tasks;
}

function newsDocs(items: NewsItem[], source: string): DocInput[] {
  return items.map((i) => ({ source, url: i.url, title: i.title, text: `${i.title}. ${i.summary} (${i.source})`, published_at: i.published_at }));
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function boamp(name: string): Promise<DocInput[]> {
  const url = `https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records?where=${encodeURIComponent(`"${name}"`)}&order_by=dateparution%20desc&limit=20`;
  const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`BOAMP indisponible (HTTP ${r.status}).`);
  const json = (await r.json()) as { results?: any[] };
  return (json.results ?? []).map((x) => {
    const parts = [
      x.objet && `Objet : ${x.objet}`,
      x.nomacheteur && `Acheteur : ${x.nomacheteur}`,
      x.titulaire && `Titulaire : ${Array.isArray(x.titulaire) ? x.titulaire.join(", ") : x.titulaire}`,
      x.nature_libelle && `Nature : ${x.nature_libelle}`,
      x.descripteur_libelle && `Descripteurs : ${[].concat(x.descripteur_libelle).join(", ")}`,
    ].filter(Boolean);
    let extra = "";
    if (typeof x.donnees === "string") extra = x.donnees.replace(/[{}"\[\]]/g, " ").replace(/\s+/g, " ").slice(0, 4000);
    return {
      source: "boamp",
      url: x.url_avis || `https://www.boamp.fr/pages/avis/?q=idweb:%22${encodeURIComponent(x.idweb ?? "")}%22`,
      title: `BOAMP — ${x.objet ?? x.idweb ?? "avis"}`.slice(0, 300),
      text: `${parts.join(". ")}. ${extra}`.trim(),
      published_at: x.dateparution ? new Date(x.dateparution).toISOString() : null,
    };
  });
}

async function ted(name: string): Promise<DocInput[]> {
  const body = { query: `(winner-name ~ "${name.replace(/"/g, "")}" OR organisation-name-tenderer ~ "${name.replace(/"/g, "")}") AND place-of-performance IN (FRA)`, fields: ["publication-number", "notice-title", "buyer-name", "winner-name", "publication-date"], limit: 20, page: 1, scope: "ALL" };
  const r = await fetch("https://api.ted.europa.eu/v3/notices/search", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`TED indisponible (HTTP ${r.status}).`);
  const json = (await r.json()) as { notices?: any[] };
  const pick = (v: any): string => (v == null ? "" : typeof v === "string" ? v : Array.isArray(v) ? v.map(pick).join(", ") : v.fra ?? v.FRA ?? v.eng ?? v.ENG ?? Object.values(v).map(pick).join(", "));
  return (json.notices ?? []).map((n) => {
    const id = n["publication-number"];
    return {
      source: "ted",
      url: `https://ted.europa.eu/fr/notice/-/detail/${id}`,
      title: `TED — ${pick(n["notice-title"]).slice(0, 250)}`,
      text: `Avis ${id}. Objet : ${pick(n["notice-title"])}. Acheteur : ${pick(n["buyer-name"])}. Attributaire : ${pick(n["winner-name"])}.`,
      published_at: n["publication-date"] ? new Date(String(n["publication-date"]).slice(0, 10)).toISOString() : null,
    };
  });
}

async function brave(q: string): Promise<DocInput[]> {
  const key = env("BRAVE_API_KEY");
  if (!key) return [];
  const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&country=fr&search_lang=fr&count=20`, { headers: { Accept: "application/json", "X-Subscription-Token": key }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Brave Search indisponible (HTTP ${r.status}).`);
  const json = (await r.json()) as { web?: { results?: any[] } };
  return (json.web?.results ?? []).map((x) => ({
    source: /linkedin\.com/.test(x.url) ? "linkedin" : /(indeed|apec|hellowork|welcometothejungle|francetravail|michaelpage)/.test(x.url) ? "emploi" : /(marches|boamp)/.test(x.url) ? "appels_offres" : "recherche",
    url: x.url,
    title: decodeEntities(String(x.title ?? "").replace(/<[^>]+>/g, "")),
    text: decodeEntities(`${x.title ?? ""}. ${x.description ?? ""} ${(x.extra_snippets ?? []).join(" ")}`.replace(/<[^>]+>/g, "")),
    published_at: x.page_age ? new Date(x.page_age).toISOString() : null,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Exécute une tâche de collecte et enregistre les documents nouveaux ou modifiés. */
export async function runCollectTask(c: Competitor, task: CollectTask): Promise<{ added: number; updated: number; skipped: number; log: string[] }> {
  const log: string[] = [];
  let docs: DocInput[] = [];
  const started = Date.now();
  if (task.type === "site") {
    // Les URL viennent du navigateur : on n'accepte que celles du site déclaré du concurrent.
    const host = c.website ? new URL(c.website).hostname.replace(/^www\./, "") : "";
    let list: unknown = [];
    try { list = JSON.parse(task.param); } catch { list = []; }
    const urls = (Array.isArray(list) ? list : []).filter((u): u is string => {
      try { return typeof u === "string" && !!host && new URL(u).hostname.replace(/^www\./, "").endsWith(host); } catch { return false; }
    }).slice(0, 6);
    for (const u of urls) {
      if (Date.now() - started > 40_000) { log.push("Temps limite atteint : pages restantes ignorées."); break; }
      try {
        const r = await safeFetch(u, { timeoutMs: 8000 });
        if (r.status >= 400 || !/html/i.test(r.contentType)) { log.push(`Ignorée (${r.status}) : ${u}`); continue; }
        const { title, text } = htmlToText(r.text);
        if (text.length < 200) continue;
        docs.push({ source: "site", url: r.url, title: title || u, text: text.slice(0, 20000), published_at: null });
      } catch (e) {
        log.push(`${frError(e, "Page injoignable")} — ${u}`);
      }
    }
  } else if (task.type === "news") {
    try {
      const items = await fetchNews(task.param);
      docs = newsDocs(items.filter((i) => textNamesCompany(`${i.title} ${i.summary}`, c.name)).slice(0, 40), /site:/.test(task.param) ? "presse" : /recrut/.test(task.param) ? "emploi" : /Salon/.test(task.param) ? "salon" : "actualites");
    } catch (e) {
      log.push(frError(e, "Google Actualités indisponible."));
    }
  } else if (task.type === "boamp") {
    try { docs = await boamp(task.param); } catch (e) { log.push(frError(e, "BOAMP indisponible.")); }
  } else if (task.type === "ted") {
    try { docs = await ted(task.param); } catch (e) { log.push(frError(e, "TED indisponible.")); }
  } else if (task.type === "web") {
    try { docs = (await brave(task.param)).filter((d) => textNamesCompany(d.text, c.name)); } catch (e) { log.push(frError(e, "Recherche web indisponible.")); }
  }
  const res = await saveDocuments(c.id, docs);
  log.unshift(`${task.label} : ${docs.length} document(s) trouvé(s), ${res.added} nouveau(x), ${res.updated} modifié(s).`);
  return { ...res, log };
}

export async function saveDocuments(competitorId: string, docs: DocInput[]): Promise<{ added: number; updated: number; skipped: number }> {
  let added = 0, updated = 0, skipped = 0;
  const unique = [...new Map(docs.filter((d) => d.url && d.text).map((d) => [d.url, d])).values()];
  if (!unique.length) return { added, updated, skipped };
  const existing = must(await db().from("documents").select("id,url,hash").eq("competitor_id", competitorId).in("url", unique.map((d) => d.url)), "documents") as { id: string; url: string; hash: string }[];
  const byUrl = new Map(existing.map((e) => [e.url, e]));
  const inserts = [];
  for (const d of unique) {
    const hash = await sha256Hex(d.text);
    const prev = byUrl.get(d.url);
    if (!prev) { inserts.push({ competitor_id: competitorId, source: d.source, url: d.url, title: d.title.slice(0, 500), text: d.text, published_at: d.published_at, hash }); added++; }
    else if (prev.hash !== hash) {
      await db().from("documents").update({ text: d.text, title: d.title.slice(0, 500), hash, analyzed_hash: null, published_at: d.published_at }).eq("id", prev.id);
      updated++;
    } else skipped++;
  }
  if (inserts.length) must(await db().from("documents").insert(inserts), "documents");
  await db().from("competitors").update({ last_collected_at: new Date().toISOString() }).eq("id", competitorId);
  return { added, updated, skipped };
}

// Récupération web prudente : http(s) uniquement, blocage des adresses internes (SSRF), robots.txt respecté,
// délai et taille bornés. Jamais de LinkedIn / Instagram / Facebook.
import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { decodeEntities } from "./fetcher-text";
export { decodeEntities };

export const USER_AGENT = "CATchBot/1.0 (+veille concurrentielle; respecte robots.txt)";
const BLOCKED_HOSTS = /(^|\.)(linkedin\.com|instagram\.com|facebook\.com|fb\.com|licdn\.com)$/i;

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("URL invalide."); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Seules les URL http(s) sont autorisées.");
  if (u.username || u.password) throw new Error("URL avec identifiants refusée.");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("Port non autorisé.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTS.test(host)) throw new Error("Source non collectée (réseau social : liens de recherche uniquement).");
  if (/^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) throw new Error("Hôte interne refusé.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error("Adresse interne refusée.");
  return u;
}

const robotsCache = new Map<string, { at: number; disallow: string[] }>();

export function parseRobots(txt: string): string[] {
  const lines = txt.split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim());
  const rules: string[] = [];
  let applies = false, inGroup = false;
  for (const l of lines) {
    const [k, ...rest] = l.split(":");
    const key = k?.trim().toLowerCase(), val = rest.join(":").trim();
    if (key === "user-agent") {
      if (!inGroup) applies = false;
      inGroup = true;
      if (val === "*" || /catchbot/i.test(val)) applies = true;
    } else if (key === "disallow" || key === "allow") {
      inGroup = false;
      if (applies && key === "disallow" && val) rules.push(val);
    }
  }
  return rules;
}

export async function robotsAllowed(u: URL): Promise<boolean> {
  const key = u.origin;
  let entry = robotsCache.get(key);
  if (!entry || Date.now() - entry.at > 3600_000) {
    let disallow: string[] = [];
    try {
      const r = await fetch(`${u.origin}/robots.txt`, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(5000), redirect: "follow" });
      if (r.ok) disallow = parseRobots((await r.text()).slice(0, 200_000));
    } catch { /* robots.txt absent : autorisé */ }
    entry = { at: Date.now(), disallow };
    robotsCache.set(key, entry);
  }
  const path = u.pathname + u.search;
  return !entry.disallow.some((d) => path.startsWith(d.replace(/\*.*$/, "")));
}

export async function safeFetch(raw: string, opts: { timeoutMs?: number; maxBytes?: number; checkRobots?: boolean; accept?: string } = {}): Promise<{ url: string; status: number; text: string; contentType: string }> {
  let u = await assertPublicUrl(raw);
  if (opts.checkRobots !== false && !(await robotsAllowed(u))) throw new Error("Page interdite par robots.txt.");
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(u, { headers: { "User-Agent": USER_AGENT, Accept: opts.accept ?? "text/html,application/xml,text/xml;q=0.9,*/*;q=0.5", "Accept-Language": "fr-FR,fr;q=0.9" }, redirect: "manual", signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      u = await assertPublicUrl(new URL(res.headers.get("location")!, u).toString());
      continue;
    }
    break;
  }
  if (!res) throw new Error("Aucune réponse.");
  const max = opts.maxBytes ?? 1_500_000;
  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      chunks.push(value);
      if (size > max) { await reader.cancel(); break; }
    }
  }
  const buf = new Uint8Array(Math.min(size, max));
  let off = 0;
  for (const c of chunks) { const part = c.slice(0, Math.max(0, buf.length - off)); buf.set(part, off); off += part.length; if (off >= buf.length) break; }
  return { url: u.toString(), status: res.status, text: new TextDecoder("utf-8").decode(buf), contentType: res.headers.get("content-type") ?? "" };
}

/** Texte lisible d'une page HTML (sans scripts, menus ni pieds de page). */
export function htmlToText(html: string): { title: string; text: string } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim());
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body).replace(/[ \t ]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { title, text };
}

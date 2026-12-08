// Flux RSS Google Actualités (sans clé) : France uniquement (hl=fr, gl=FR, ceid=FR:fr).
import { decodeEntities } from "./fetcher-text";
import { textNamesCompany } from "./normalize";

export type NewsItem = { title: string; url: string; source: string; published_at: string | null; summary: string };

export function googleNewsUrl(query: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=fr&gl=FR&ceid=FR:fr`;
}

/** Lecture tolérante des dates de flux (RFC 822, ISO 8601). Renvoie null si illisible. */
export function parseFeedDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = s.trim();
  const d = new Date(t);
  if (!isNaN(+d)) return d.toISOString();
  const m = t.match(/(\d{1,2})\s+([A-Za-zéû]+)\.?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const months: Record<string, number> = { jan: 0, janv: 0, feb: 1, fev: 1, fevr: 1, mar: 2, mars: 2, apr: 3, avr: 3, may: 4, mai: 4, jun: 5, juin: 5, jul: 6, juil: 6, aug: 7, aout: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
    const key = m[2].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const mon = months[key] ?? months[key.slice(0, 3)];
    if (mon !== undefined) return new Date(Date.UTC(+m[3], mon, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))).toISOString();
  }
  return null;
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  return decodeEntities(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim();
}

export function parseRss(xml: string): NewsItem[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  return items.map((it) => {
    let title = tag(it, "title");
    const source = tag(it, "source");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = tag(it, "link") || (it.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    const desc = tag(it, "description") || tag(it, "summary");
    return {
      title,
      url: link,
      source: source || (link ? safeHost(link) : ""),
      published_at: parseFeedDate(tag(it, "pubDate") || tag(it, "published") || tag(it, "updated") || tag(it, "dc:date")),
      summary: desc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500),
    };
  }).filter((i) => i.title && i.url);
}

function safeHost(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
}

export async function fetchNews(query: string, timeoutMs = 8000): Promise<NewsItem[]> {
  let res: Response;
  try {
    res = await fetch(googleNewsUrl(query), { headers: { "User-Agent": "Mozilla/5.0 (CATch veille)", Accept: "application/rss+xml,application/xml" }, signal: AbortSignal.timeout(timeoutMs), next: { revalidate: 900 } } as RequestInit);
  } catch (e) {
    const timeout = e instanceof Error && /timeout|abort/i.test(e.name + e.message);
    throw new Error(timeout ? "Google Actualités n'a pas répondu à temps : réessayez plus tard." : "Google Actualités est injoignable pour le moment : réessayez plus tard.");
  }
  if (!res.ok) throw new Error(`Google Actualités indisponible (HTTP ${res.status}).`);
  return parseRss(await res.text());
}

/** Ne garde que les actualités qui nomment l'entreprise (titre ou résumé), triées par date décroissante. */
export function selectNewsAbout(items: NewsItem[], company: string, competitors: string[] = []): (NewsItem & { competitors: string[] })[] {
  const seen = new Set<string>();
  return items
    .filter((i) => textNamesCompany(`${i.title} ${i.summary}`, company))
    .filter((i) => {
      const k = i.url || i.title;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((i) => ({ ...i, competitors: competitors.filter((c) => textNamesCompany(`${i.title} ${i.summary}`, c)) }))
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
}

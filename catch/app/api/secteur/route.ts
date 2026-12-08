import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { fetchNews, type NewsItem } from "@/lib/rss";
import { THEMES, mergeSectorItems, pressQuery } from "@/lib/secteur";
import { sectorCache, SECTOR_TTL } from "@/lib/secteur-cache";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const cache = sectorCache;
const TTL = SECTOR_TTL;

export const GET = handle(async (req: Request) => {
  await requireUser();
  const url = new URL(req.url);
  const id = url.searchParams.get("theme") ?? "marches";
  const theme = THEMES.find((t) => t.id === id);
  if (!theme) return fail(400, "Thème inconnu.");
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL && url.searchParams.get("refresh") !== "1") return ok({ ...hit, cached: true });
  const errors: string[] = [];
  const open: NewsItem[][] = [];
  const press = new Set<string>();
  await Promise.all([
    ...theme.queries.slice(0, 3).map(async (q) => {
      try { open.push(await fetchNews(`${q} when:60d`)); } catch (e) { errors.push(e instanceof Error ? e.message : String(e)); }
    }),
    (async () => {
      try {
        const items = await fetchNews(`${pressQuery(theme.queries[0].replace(/ OR .*/, "").split(" ").slice(0, 3).join(" "))} when:90d`);
        for (const i of items) press.add(i.url);
        open.unshift(items);
      } catch (e) { errors.push(e instanceof Error ? e.message : String(e)); }
    })(),
  ]);
  const items = mergeSectorItems(open, press).slice(0, 80);
  const entry = { at: Date.now(), items, errors: [...new Set(errors)] };
  if (items.length) cache.set(id, entry);
  return ok({ ...entry, cached: false });
});

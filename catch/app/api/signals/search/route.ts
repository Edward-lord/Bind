import { db, must } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { fetchNews } from "@/lib/rss";
import { SIGNAL_QUERIES, classifySignal, signalQuery, titleCitesCompetitor } from "@/lib/signals";

export const maxDuration = 60;

const BATCH = 3;

/** Recherche de nouveaux signaux, par lots de 3 concurrents (offset), 5 requêtes Google Actualités chacun. */
export const POST = handle(async (req: Request) => {
  await requireUser();
  const { offset = 0 } = await readJson<{ offset?: number }>(req, 1000);
  const comps = must(await db().from("competitors").select("id,name").order("name"), "concurrents") as { id: string; name: string }[];
  const slice = comps.slice(offset, offset + BATCH);
  const log: string[] = [];
  let inserted = 0;
  const since = Date.now() - 90 * 86400_000;
  for (const c of slice) {
    const rows: Record<string, unknown>[] = [];
    await Promise.all(SIGNAL_QUERIES.map(async (sq) => {
      try {
        const items = await fetchNews(signalQuery(c.name, sq.q));
        for (const it of items) {
          if (!titleCitesCompetitor(it.title, it.summary, c.name)) continue; // écarte les résultats qui ne citent pas le concurrent
          if (it.published_at && new Date(it.published_at).getTime() < since) continue;
          rows.push({ competitor_id: c.id, competitor_name: c.name, kind: classifySignal(`${it.title} ${it.summary}`), title: it.title.slice(0, 400), url: it.url, source: it.source, published_at: it.published_at });
        }
      } catch (e) {
        log.push(`${c.name} : ${e instanceof Error ? e.message : "Google Actualités indisponible."}`);
      }
    }));
    const unique = [...new Map(rows.map((r) => [r.url as string, r])).values()];
    if (unique.length) {
      const res = await db().from("signals").upsert(unique, { onConflict: "competitor_id,url", ignoreDuplicates: true }).select("id");
      const n = (must(res, "signaux") as unknown[]).length;
      inserted += n;
      log.push(`${c.name} : ${unique.length} résultat(s), ${n} nouveau(x).`);
    } else log.push(`${c.name} : aucun résultat citant le concurrent.`);
  }
  const next = offset + BATCH < comps.length ? offset + BATCH : null;
  return ok({ inserted, log, next, total: comps.length });
});

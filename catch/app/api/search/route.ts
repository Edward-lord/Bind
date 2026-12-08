import { db, must } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { normText } from "@/lib/normalize";

export const dynamic = "force-dynamic";

/** Recherche rapide (palette Ctrl/Cmd + K et suggestions « Dans la veille »). */
export const GET = handle(async (req: Request) => {
  await requireUser();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return ok({ targets: [], competitors: [] });
  const like = `%${q.replace(/[%_,()]/g, " ")}%`;
  const [t, c] = await Promise.all([
    db().from("targets").select("id,company,kind,status,priority,sector").ilike("company", like).order("score", { ascending: false }).limit(8),
    db().from("competitors").select("id,name").ilike("name", like).limit(5),
  ]);
  const nq = normText(q);
  const targets = (must(t, "cibles") as { company: string }[]).sort((a, b) => Number(normText(b.company).startsWith(nq)) - Number(normText(a.company).startsWith(nq)));
  return ok({ targets, competitors: must(c, "concurrents") });
});

import { db, must } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const POST = handle(async (req: Request) => {
  await requireUser();
  const { ids, all } = await readJson<{ ids?: string[]; all?: boolean }>(req, 100_000);
  let q = db().from("signals").update({ seen: true }).eq("seen", false);
  if (!all) q = q.in("id", (ids ?? []).slice(0, 1000));
  must(await q, "signaux");
  return ok({ ok: true });
});

import { db, must } from "@/lib/db";
import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { normName } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  await requireUser();
  const subject = new URL(req.url).searchParams.get("subject");
  let q = db().from("notes").select("id,scope,subject,content,created_at").order("created_at", { ascending: false }).limit(100);
  if (subject) q = q.eq("subject_norm", normName(subject));
  return ok({ notes: must(await q, "notes") });
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{ scope?: string; subject?: string; content?: string }>(req, 20_000);
  const content = String(body.content ?? "").trim().slice(0, 4000);
  if (!content) return fail(400, "La note est vide.");
  const scope = ["entreprise", "concurrent", "general"].includes(String(body.scope)) ? String(body.scope) : body.subject ? "entreprise" : "general";
  const subject = String(body.subject ?? "").trim().slice(0, 160) || null;
  must(await db().from("notes").insert({ scope, subject, subject_norm: subject ? normName(subject) : null, content, user_id: user.id }), "notes");
  return ok({ ok: true });
});

export const DELETE = handle(async (req: Request) => {
  await requireUser();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail(400, "Note non précisée.");
  must(await db().from("notes").delete().eq("id", id), "notes");
  return ok({ ok: true });
});

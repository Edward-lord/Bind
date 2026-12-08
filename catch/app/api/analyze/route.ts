import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { planExtraction, planEvaluation, startExtraction, startEvaluation } from "@/lib/analysis";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Estimation avant lancement : « 42 tâches à traiter ». */
export const GET = handle(async (req: Request) => {
  await requireUser();
  const url = new URL(req.url);
  const step = url.searchParams.get("step");
  const competitor = url.searchParams.get("competitor") ?? undefined;
  if (step === "extract") {
    const p = await planExtraction(competitor);
    return ok({ step, tasks: p.batches.length, documents: p.documents });
  }
  if (step === "evaluate") {
    const force = url.searchParams.get("force") === "1";
    const ids = url.searchParams.get("ids")?.split(",").filter(Boolean);
    const todo = await planEvaluation({ force, ids });
    return ok({ step, tasks: todo.length });
  }
  return fail(400, "Étape inconnue.");
});

/** Lancement après confirmation : crée les tâches IA dans la file. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{ step?: string; confirm?: boolean; force?: boolean; ids?: string[]; competitor?: string }>(req);
  if (!body.confirm) return fail(400, "Confirmation requise avant de créer les tâches.");
  if (body.step === "extract") return ok({ created: (await startExtraction(user.id, body.competitor)).length });
  if (body.step === "evaluate") {
    const jobIds = await startEvaluation(user.id, { force: !!body.force, ids: body.ids?.slice(0, 2000) });
    return ok({ created: jobIds.length, job_ids: jobIds });
  }
  return fail(400, "Étape inconnue.");
});

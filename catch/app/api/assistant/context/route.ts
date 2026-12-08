import { handle, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assistantData, contextForClaude } from "@/lib/assistant";

export const maxDuration = 30;

/** « Copier le contexte pour Claude » : question + données utiles, à coller dans claude.ai. */
export const POST = handle(async (req: Request) => {
  await requireUser();
  const body = await readJson<{ question?: string; history?: { role: string; content: string }[] }>(req, 60_000);
  const data = await assistantData(String(body.question ?? "Fais-moi un point sur la veille."), Array.isArray(body.history) ? body.history : []);
  return ok({ text: contextForClaude(data) });
});

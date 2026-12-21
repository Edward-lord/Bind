import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handle, ok, readJson } from "@/lib/api";
import { parseNames, searchClients } from "@/lib/client-search";
import { loadKnown } from "@/lib/client-search-store";

// Rapproche une liste de noms (un par ligne) avec les entreprises connues. Aucune écriture.
export const POST = handle(async (req: Request) => {
  await requirePermission("search_client");
  const { text } = z.object({ text: z.string().max(20_000) }).parse(await readJson(req, 30_000));
  const parsed = parseNames(text);
  return ok({ ...parsed, results: searchClients(parsed.names, await loadKnown()) });
});

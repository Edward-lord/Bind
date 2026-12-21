import { requireUser } from "@/lib/auth";
import { handle, ok } from "@/lib/api";
import { loadMap } from "@/lib/map-store";

// Carte et tableau de bord : lecture ouverte à tout utilisateur actif.
export const GET = handle(async () => {
  await requireUser();
  return ok(await loadMap());
});

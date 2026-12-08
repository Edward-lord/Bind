import { handle, ok, fail, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { buildProfile, profileFacts } from "@/lib/profile";
import { mapRegistry } from "@/lib/registry";
import { createJob, workerState } from "@/lib/jobs";
import { CAT_SERVICES } from "@/lib/services";

export const maxDuration = 30;

/** « Préparer la prospection » : crée une tâche plan_prospection avec les faits numérotés de la fiche affichée. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{ q?: string; registry?: unknown }>(req, 200_000);
  const q = String(body.q ?? "").trim();
  if (!q) return fail(400, "Entreprise non précisée.");
  const profile = await buildProfile(q);
  const registry = body.registry ? mapRegistry(body.registry) : null;
  const facts = profileFacts(profile, registry);
  const isClient = profile.crm?.status === "client";
  const job = await createJob(
    "plan_prospection",
    {
      entreprise: registry?.name ?? profile.name,
      situation: isClient ? "Déjà client de CAT : développement de compte (nouveaux flux, nouveaux sites, nouveaux services)." : profile.crm ? `Compte CRM existant, statut ${profile.crm.status} : (re)conquête.` : "Absente du CRM : conquête.",
      fonctions_ciblees: profile.roles.slice(0, 3).map((r) => r.label),
      services_possibles: CAT_SERVICES,
      faits: facts,
    },
    { subject: registry?.name ?? profile.name, userId: user.id },
  );
  return ok({ job_id: job.id, facts, worker: await workerState() });
});

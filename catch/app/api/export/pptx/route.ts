import { db, must } from "@/lib/db";
import { handle, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { loadExportData, type ExTarget } from "@/lib/export-data";
import { buildVeillePptx, buildFichePptx, buildBusinessCasePptx } from "@/lib/export-pptx";
import { buildProfile } from "@/lib/profile";
import { searchRegistry, type Registry } from "@/lib/registry";
import { bestMatch, slug } from "@/lib/normalize";
import type { ProspectPlan } from "@/lib/schemas";

export const maxDuration = 60;

const MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const file = (buf: Buffer, name: string) => new Response(new Uint8Array(buf), { headers: { "Content-Type": MIME, "Content-Disposition": `attachment; filename="${name}"` } });

export const GET = handle(async (req: Request) => {
  await requireUser();
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "veille";
  const day = new Date().toISOString().slice(0, 10);
  if (type === "veille") return file(await buildVeillePptx(await loadExportData()), `CATch_veille_${day}.pptx`);

  if (type === "fiche") {
    const q = url.searchParams.get("q")?.trim();
    if (!q) return fail(400, "Entreprise non précisée.");
    const profile = await buildProfile(q);
    let registry = (profile.target?.registry as Registry | null) ?? null;
    if (!registry || (registry as unknown as { not_found?: boolean }).not_found) {
      try { const r = await searchRegistry(q, 5); registry = bestMatch(q, r, (x) => x.name)?.item ?? r[0] ?? null; } catch { registry = null; }
    }
    let plan: ProspectPlan | null = null;
    const jobId = url.searchParams.get("plan");
    if (jobId) {
      const j = must(await db().from("ai_jobs").select("status,result").eq("id", jobId).maybeSingle(), "la file") as { status: string; result: ProspectPlan } | null;
      if (j?.status === "terminee") plan = j.result;
    }
    const buf = await buildFichePptx({
      name: registry?.name ?? profile.name,
      registry,
      crm: profile.crm,
      segments: profile.segments,
      competitors: profile.competitors,
      roles: profile.roles,
      news: profile.news,
      target: profile.target as never,
      plan,
    });
    return file(buf, `CATch_fiche_${slug(q)}_${day}.pptx`);
  }

  if (type === "business") {
    const id = url.searchParams.get("id");
    if (!id) return fail(400, "Entreprise non précisée.");
    const t = must(await db().from("targets").select("*").eq("id", id).maybeSingle(), "cibles") as ExTarget | null;
    if (!t) return fail(404, "Entreprise introuvable.");
    return file(await buildBusinessCasePptx(t, t.evidence_count), `CATch_business_case_${slug(t.company)}_${day}.pptx`);
  }
  return fail(400, "Type d'export inconnu.");
});

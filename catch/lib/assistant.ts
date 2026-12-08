// Assistant : les « outils » (statistiques, recherche, fiche, profil, notes) sont exécutés côté application
// et leurs résultats fournis dans les données de la tâche chat. L'assistant n'invente jamais de chiffre.
import "server-only";
import { db, must, selectAll } from "./db";
import { normText } from "./normalize";
import { buildProfile } from "./profile";
import { buildPrompt, instructionsFor, clip } from "./prompts";

type Lite = { id: string; company: string; norms: string[]; kind: string; status: string; priority: string; score: number; confidence: number; sector: string | null; competitors: string[]; summary: string | null; cat_status: string | null; pipeline_status: string; angle: string | null };

export async function assistantData(question: string, history: { role: string; content: string }[]) {
  const targets = await selectAll<Lite>((f, t) => db().from("targets").select("id,company,norms,kind,status,priority,score,confidence,sector,competitors,summary,cat_status,pipeline_status,angle").range(f, t));
  const comps = must(await db().from("competitors").select("name"), "concurrents") as { name: string }[];
  const inScope = targets.filter((t) => t.sector !== "Hors périmètre");
  const count = (f: (t: Lite) => boolean) => inScope.filter(f).length;
  const stats = {
    entreprises_identifiees: inScope.length,
    opportunites_pas_encore_chez_nous: count((t) => t.kind === "opportunite"),
    clients_communs_a_defendre: count((t) => t.kind === "risque"),
    clients_confirmes: count((t) => t.status === "client_confirme"),
    clients_probables: count((t) => t.status === "client_probable"),
    signaux_faibles: count((t) => t.status === "signal_faible"),
    priorite_haute: count((t) => t.priority === "haute"),
    concurrents_suivis: comps.map((c) => c.name),
    par_concurrent: Object.fromEntries(comps.map((c) => [c.name, inScope.filter((t) => t.competitors.includes(c.name)).length])),
    par_secteur: inScope.reduce<Record<string, number>>((acc, t) => { const s = t.sector ?? "Non évalué"; acc[s] = (acc[s] ?? 0) + 1; return acc; }, {}),
    suivi_commercial: inScope.reduce<Record<string, number>>((acc, t) => { acc[t.pipeline_status] = (acc[t.pipeline_status] ?? 0) + 1; return acc; }, {}),
  };
  const nq = ` ${normText([question, ...history.slice(-2).map((h) => h.content)].join(" "))} `;
  const found = targets.filter((t) => [normText(t.company), ...t.norms].some((n) => n.length >= 3 && nq.includes(` ${n} `))).slice(0, 4);
  const fiches = found.map((t) => ({ entreprise: t.company, type: t.kind === "risque" ? "client commun (à défendre)" : "pas encore chez nous (à conquérir)", statut_preuve: t.status, priorite: t.priority, score: t.score, confiance: t.confidence, secteur: t.sector, concurrents: t.competitors, statut_crm: t.cat_status ?? "absent du CRM", suivi: t.pipeline_status, synthese: clip(t.summary, 400), angle: clip(t.angle, 300) }));
  // Profil par son nom (recherche inverse) si l'utilisateur cite une entreprise entre guillemets inconnue de la veille.
  const quoted = question.match(/[«"“]\s*([^»"”]{2,80})\s*[»"”]/)?.[1];
  let profil = null;
  if (quoted && !found.some((t) => normText(t.company) === normText(quoted))) {
    const p = await buildProfile(quoted, { withNews: false });
    profil = { entreprise: quoted, statut_crm: p.crm ? p.crm.status : "absent du CRM", concurrents: p.competitors.map((c) => `${c.name} (${c.level})`), typologie: p.segments, notes: p.notes.slice(0, 3).map((n) => n.content) };
  }
  const top = (k: string) => inScope.filter((t) => t.kind === k).sort((a, b) => b.score - a.score).slice(0, 5).map((t) => `${t.company} (score ${t.score}, ${t.status}, ${t.competitors.join("/")})`);
  return {
    question: question.slice(0, 2000),
    historique: history.slice(-6).map((h) => ({ role: h.role === "assistant" ? "assistant" : "utilisateur", contenu: clip(h.content, 800) })),
    outils: { statistiques: stats, recherche_entreprises: fiches, profil_par_nom: profil, top_opportunites: top("opportunite"), top_risques: top("risque") },
  };
}

export function contextForClaude(data: Awaited<ReturnType<typeof assistantData>>): string {
  return buildPrompt(instructionsFor("chat"), data);
}

import Link from "next/link";
import { db } from "@/lib/db";
import { getT, getLang } from "@/lib/i18n-server";
import { queueCounts, workerState } from "@/lib/jobs";
import { WorkerPill } from "@/components/WorkerPill";
import { TopList } from "@/components/TopList";
import { IconDownload } from "@/components/Icons";

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */
async function count(table: string, f?: (q: any) => any): Promise<number> {
  let q: any = db().from(table).select("id", { count: "exact", head: true });
  if (f) q = f(q);
  return ((await q) as { count: number | null }).count ?? 0;
}
const IN_SCOPE = 'sector.is.null,sector.neq."Hors périmètre"';
/* eslint-enable @typescript-eslint/no-explicit-any */

export default async function Dashboard() {
  const t = await getT();
  const lang = await getLang();
  let data;
  try {
    const [accounts, competitors, documents, pendingDocs, targets, assessed, opps, risks, verified, high, signals, queue, worker, topR, topO] = await Promise.all([
      count("cat_accounts"),
      count("competitors"),
      count("documents"),
      count("documents", (q) => q.is("analyzed_hash", null)),
      count("targets"),
      count("targets", (q) => q.not("assessed_at", "is", null)),
      count("targets", (q) => q.eq("kind", "opportunite").or(IN_SCOPE)),
      count("targets", (q) => q.eq("kind", "risque").or(IN_SCOPE)),
      count("mentions", (q) => q.eq("verified", true)),
      count("targets", (q) => q.eq("priority", "haute")),
      count("signals", (q) => q.eq("seen", false)),
      queueCounts(),
      workerState(),
      db().from("targets").select("id,company,competitors,status,priority,score,cat_owner").eq("kind", "risque").or(IN_SCOPE).order("score", { ascending: false }).limit(6),
      db().from("targets").select("id,company,competitors,status,priority,score,cat_owner").eq("kind", "opportunite").or(IN_SCOPE).order("score", { ascending: false }).limit(6),
    ]);
    data = { accounts, competitors, documents, pendingDocs, targets, assessed, opps, risks, verified, high, signals, queue, worker, topR: topR.data ?? [], topO: topO.data ?? [] };
  } catch (e) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Tableau de bord")}</h1></div></div>
        <div className="alert error">{t("Base de données indisponible : vérifiez la configuration Supabase et que le schéma SQL a été appliqué.")} ({e instanceof Error ? e.message : ""})</div>
      </>
    );
  }
  const d = data;
  const steps = [
    { t: "Importer le CRM", done: d.accounts > 0, href: "/crm", hint: d.accounts ? `${d.accounts} ${t("comptes")}` : t("Export SugarCRM .xlsx ou .csv") },
    { t: "Ajouter les concurrents", done: d.competitors > 0, href: "/concurrents", hint: d.competitors ? `${d.competitors} ${t("concurrents")}` : t("Nom + site") },
    { t: "Collecter", done: d.documents > 0, href: "/concurrents", hint: d.documents ? t(d.documents > 1 ? "{n} documents" : "{n} document", { n: d.documents }) : t("Sites, presse, appels d'offres") },
    { t: "Analyser", done: d.documents > 0 && d.pendingDocs === 0 && d.assessed > 0, href: "/concurrents", hint: d.pendingDocs ? t(d.pendingDocs > 1 ? "{n} documents à analyser" : "{n} document à analyser", { n: d.pendingDocs }) : t(d.assessed > 1 ? "{n} entreprises évaluées" : "{n} entreprise évaluée", { n: d.assessed }) },
    { t: "Exploiter", done: false, href: "/clients", hint: t("Fiches, décideurs, exports") },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <>
      <div className="welcome">
        <div>
          <h1>{t("Bonjour")}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>{t("Clients de nos concurrents : comptes à défendre et comptes à conquérir — France, Cargo France et MOTObyCAT.")}</p>
        </div>
        <div className="welcome-figs">
          <div className="fig"><div className="n">{d.opps}</div><div className="l">{t("opportunités")}</div></div>
          <div className="fig"><div className="n">{d.risks}</div><div className="l">{t("clients communs")}</div></div>
          <div className="fig"><div className="n">{d.competitors}</div><div className="l">{t("concurrents")}</div></div>
        </div>
      </div>

      <ol className="steps" aria-label={t("Parcours")} style={{ listStyle: "none", padding: 0 }}>
        {steps.map((s, i) => (
          <li key={s.t} className={`step ${s.done ? "done" : ""} ${i === current ? "current" : ""}`} aria-current={i === current ? "step" : undefined}>
            <Link href={s.href} style={{ textDecoration: "none" }}>
              <div className="num">{t("Étape")} {i + 1}{s.done ? " ✓" : ""}</div>
              <div className="t">{t(s.t)}</div>
              <div className="small muted">{s.hint}</div>
            </Link>
          </li>
        ))}
      </ol>

      <div className="kpis">
        <div className="kpi"><WorkerPill initial={d.worker} lang={lang} /></div>
        <div className="kpi"><div className="n">{d.queue.en_attente + d.queue.en_cours}</div><div className="l">{t("tâches IA en attente")}{d.queue.erreur ? ` · ${d.queue.erreur} ${t("en erreur")}` : ""}</div></div>
        <div className="kpi"><div className="n">{d.targets}</div><div className="l">{t("entreprises identifiées")}</div></div>
        <div className="kpi"><div className="n">{d.verified}</div><div className="l">{t("preuves vérifiées")}</div></div>
        <div className="kpi"><div className="n">{d.high}</div><div className="l">{t("priorité haute")}</div></div>
        <div className="kpi"><div className="n">{d.signals}</div><div className="l">{t("nouveaux signaux")}</div></div>
      </div>

      <div className="grid-main">
        <div>
          <TopList title={t("Top risques — clients communs à défendre")} items={d.topR} empty={t("Aucun client commun identifié. Importez le CRM puis analysez les concurrents.")} href="/clients?tab=communs" />
          <TopList title={t("Top opportunités — pas encore chez nous")} items={d.topO} empty={t("Aucune opportunité pour l'instant. Ajoutez des concurrents et lancez la collecte.")} href="/clients?tab=opportunites" />
        </div>
        <aside>
          <div className="card">
            <h3>{t("Check-list")}</h3>
            <ul className="list checklist">
              {[
                [d.accounts > 0, "Importer l'export SugarCRM"],
                [d.competitors >= 3, "Suivre au moins 3 concurrents"],
                [d.documents > 0, "Collecter les sources publiques"],
                [d.pendingDocs === 0 && d.documents > 0, "Analyser tous les documents"],
                [d.assessed > 0, "Évaluer les entreprises"],
                [d.worker.connected, "Connecter le poste Claude"],
              ].map(([ok, l]) => (
                <li key={l as string}><span className={`tick ${ok ? "ok" : ""}`} aria-hidden="true">{ok ? "✓" : ""}</span><span>{t(l as string)}</span></li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h3>{t("Exports")}</h3>
            <div className="stack">
              <a className="btn" href="/api/export/xlsx"><IconDownload />{t("Excel de prospection")}</a>
              <a className="btn" href="/api/export/pptx?type=veille"><IconDownload />{t("Présentation de veille (PowerPoint)")}</a>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDate } from "./fetcher";
import { useLang, useT } from "./I18n";
import { JobPanel } from "./JobPanel";
import { IconExternal, IconRefresh } from "./Icons";
import { SIGNAL_LABEL, type SignalKind } from "@/lib/signals";

type Insights = { summary: string; sectors: string[]; activities: string[]; strengths: string[]; key_clients: string[]; recent_moves: string[]; threat_level: string; updated_at?: string };
type D = {
  competitor: { id: string; name: string; website: string | null; insights: Insights | null };
  documents: { id: string; source: string; url: string; title: string | null; published_at: string | null; analyzed_hash: string | null }[];
  mentions: { company: string; relation: string; strength: string; verified: boolean; quote: string; documents: { url: string; title: string | null; source: string } | null }[];
  signals: { kind: string; title: string; url: string; source: string | null; published_at: string | null }[];
  job: { id: string; status: string } | null;
};

export function CompetitorDetail({ id }: { id: string }) {
  const t = useT();
  const lang = useLang();
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const [tab, setTab] = useState<"mentions" | "documents" | "signaux">("mentions");
  const load = useCallback(() => api<D>(`/api/competitors/${id}`).then((r) => { setD(r); if (r.job && r.job.status !== "terminee") setJob(r.job.id); }).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  const synth = async () => {
    const r = await api<{ job_id?: string; cached?: boolean }>(`/api/competitors/${id}/synth`, { method: "POST", json: { force: true } });
    if (r.job_id) setJob(r.job_id);
  };
  if (err) return <div className="alert error">{err}</div>;
  if (!d) return <div className="card"><div className="skeleton" /><div className="skeleton" /></div>;
  const c = d.competitor, ins = c.insights;
  const relLabel: Record<string, string> = { client: "Relation client", signal_prospect: "Signal prospect", partenaire: "Partenaire (exclu)", autre: "Simple citation" };
  return (
    <>
      <div className="page-head">
        <div>
          <p className="small"><Link href="/concurrents">← {t("Concurrents")}</Link></p>
          <h1>{c.name}</h1>
          <p>{c.website && <a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, "")}</a>}</p>
        </div>
        <button className="btn" onClick={synth} disabled={!!job}><IconRefresh />{ins ? t("Mettre à jour la synthèse") : t("Synthèse par Claude")}</button>
      </div>
      {job && <JobPanel jobId={job} label={t("Synthèse en attente de Claude")} onDone={() => { setJob(null); load(); }} />}
      <div className="grid-main">
        <div>
          <div className="card">
            <h2>{t("Fiche d'analyse")}</h2>
            {ins ? (
              <>
                <p>{ins.summary}</p>
                <div className="cols-2">
                  <div><h3>{t("Secteurs")}</h3><div className="chips">{ins.sectors.map((s) => <span key={s} className="badge grey">{s}</span>)}</div></div>
                  <div><h3>{t("Activités")}</h3><div className="chips">{ins.activities.map((s) => <span key={s} className="badge grey">{s}</span>)}</div></div>
                </div>
                <h3 style={{ marginTop: 12 }}>{t("Points forts")}</h3><ul>{ins.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
                <h3>{t("Mouvements récents")}</h3><ul>{ins.recent_moves.map((s) => <li key={s}>{s}</li>)}</ul>
                <p className="small muted">{t("Niveau de menace estimé")} : {t(ins.threat_level === "eleve" ? "élevé" : ins.threat_level)} · {t("Synthèse fondée sur les seuls extraits collectés.")}</p>
              </>
            ) : <p className="muted">{t("Pas encore de synthèse. Collectez puis analysez les documents, et demandez la synthèse à Claude.")}</p>}
          </div>
          <div className="card">
            <div className="tabs" role="tablist">
              <button className="tab" role="tab" aria-selected={tab === "mentions"} onClick={() => setTab("mentions")}>{t("Entreprises citées")}<span className="count">{d.mentions.length}</span></button>
              <button className="tab" role="tab" aria-selected={tab === "documents"} onClick={() => setTab("documents")}>{t("Documents")}<span className="count">{d.documents.length}</span></button>
              <button className="tab" role="tab" aria-selected={tab === "signaux"} onClick={() => setTab("signaux")}>{t("Signaux")}<span className="count">{d.signals.length}</span></button>
            </div>
            {tab === "mentions" && (d.mentions.length ? (
              <ul className="list">{d.mentions.map((m, i) => (
                <li key={i}>
                  <div className="row" style={{ gap: 6 }}><strong>{m.company}</strong><span className={`badge ${m.relation === "client" ? "green" : m.relation === "signal_prospect" ? "ocher" : "grey"}`}>{t(relLabel[m.relation] ?? m.relation)}</span><span className={`badge ${m.verified ? "green" : "grey"}`}>{m.verified ? t("Extrait vérifié") : t("Non vérifié")}</span></div>
                  <blockquote className={`quote ${m.verified ? "ok" : ""}`}>« {m.quote} »</blockquote>
                  {m.documents?.url && <a className="small" href={m.documents.url} target="_blank" rel="noopener noreferrer">{m.documents.title ?? m.documents.url} <IconExternal width={12} height={12} /></a>}
                </li>
              ))}</ul>
            ) : <p className="muted">{t("Aucune mention extraite pour l'instant.")}</p>)}
            {tab === "documents" && (
              <table className="table"><tbody>{d.documents.map((x) => (
                <tr key={x.id}><td><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title ?? x.url}</a><div className="small muted">{x.source} · {fmtDate(x.published_at, lang)}</div></td><td>{x.analyzed_hash ? <span className="badge green">{t("Analysé")}</span> : <span className="badge ocher">{t("À analyser")}</span>}</td></tr>
              ))}</tbody></table>
            )}
            {tab === "signaux" && (d.signals.length ? <ul className="list">{d.signals.map((s) => <li key={s.url}><span className="badge grey">{t(SIGNAL_LABEL[s.kind as SignalKind] ?? s.kind)}</span> <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><div className="small muted">{s.source} · {fmtDate(s.published_at, lang)}</div></li>)}</ul> : <p className="muted">{t("Aucun signal : lancez la recherche dans l'onglet Signaux.")}</p>)}
          </div>
        </div>
        <aside>
          <div className="card">
            <h3>{t("Clients identifiés")}</h3>
            {ins?.key_clients?.length ? <ul className="small">{ins.key_clients.map((k) => <li key={k}>{k}</li>)}</ul> : <p className="small muted">—</p>}
            <p className="small muted">{t("Voir aussi l'onglet Clients, filtré par concurrent.")}</p>
            <Link className="btn small" href="/clients?tab=tous">{t("Ouvrir Clients")}</Link>
          </div>
        </aside>
      </div>
    </>
  );
}

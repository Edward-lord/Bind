"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDate, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { CrmBadge, EvidenceBadge, KindBadge, PriorityBadge, PIPELINE } from "./Badges";
import { IconClose, IconDownload, IconExternal, IconRefresh } from "./Icons";
import { JobPanel } from "./JobPanel";

type Evidence = { n: number; competitor: string; relation: string; strength: string; verified: boolean; quote: string; url: string; source: string; title: string | null; published_at: string | null };
type Role = { label: string; linkedin: string; salesNav: string; fromAnalysis: boolean };
type Detail = {
  target: Record<string, unknown> & { id: string; company: string; kind: string; status: string; priority: string; score: number; confidence: number; competitors: string[]; cat_status: string | null; overlap: string | null; cat_owner: string | null; summary: string | null; angle: string | null; reasoning: string | null; signals: string[]; actions: string[]; services: string[]; caps: string[]; pipeline_status: string; assessed_at: string | null; sector: string | null; registry: { siren?: string; ville?: string; departement?: string; effectif?: string; naf_label?: string; dirigeants?: { nom: string; qualite: string | null }[]; not_found?: boolean } | null };
  evidence: Evidence[];
  notes: { content: string; created_at: string }[];
  contacts: { name: string; title: string | null; department: string | null; email: string | null; mobile: string | null }[];
  roles: Role[];
  segments: { segment: string; segmentEn: string; type: string; name: string; kind: string }[];
  job: { id: string; status: string; error: string | null } | null;
};

export function TargetDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged?: () => void }) {
  const t = useT();
  const lang = useLang();
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api<Detail>(`/api/targets/${id}`).then((r) => {
      setD(r);
      if (r.job && (r.job.status === "en_attente" || r.job.status === "en_cours" || r.job.status === "erreur")) setJobId(r.job.id);
    }).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(() => { setD(null); setJobId(null); load(); }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const recalc = async () => {
    try {
      const r = await api<{ job_id: string }>(`/api/targets/${id}/evaluate`, { method: "POST" });
      setJobId(r.job_id);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const setPipe = async (v: string) => {
    await api(`/api/targets/${id}`, { method: "PATCH", json: { pipeline_status: v } });
    setD((x) => (x ? { ...x, target: { ...x.target, pipeline_status: v } } : x));
    onChanged?.();
  };
  const addNote = async () => {
    if (!note.trim() || !d) return;
    await api("/api/notes", { method: "POST", json: { scope: "entreprise", subject: d.target.company, content: note } });
    setNote("");
    load();
  };

  const tg = d?.target;
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-head">
          <div>
            <h2 id="drawer-title">{tg?.company ?? t("Chargement…")}</h2>
            {tg && (
              <div className="row" style={{ gap: 6 }}>
                <KindBadge kind={tg.kind} />
                <EvidenceBadge status={tg.status} />
                <PriorityBadge priority={tg.priority} />
                <CrmBadge status={tg.cat_status} approx={tg.overlap === "approx"} />
                <span className="small muted mono">{t("Score")} {tg.score} · {t("confiance")} {tg.confidence}</span>
              </div>
            )}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Fermer")}><IconClose /></button>
        </div>
        <div className="drawer-body">
          {err && <div className="alert error">{err}</div>}
          {!d && !err && <><div className="skeleton" /><div className="skeleton" style={{ width: "70%" }} /><div className="skeleton" style={{ width: "85%" }} /></>}
          {d && tg && (
            <>
              <div className="row" style={{ marginBottom: 14 }}>
                <label htmlFor="pipe" className="sr-only">{t("Suivi commercial")}</label>
                <select id="pipe" className="input" style={{ width: 170 }} value={tg.pipeline_status} onChange={(e) => setPipe(e.target.value)}>
                  {PIPELINE.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
                </select>
                <Link className="btn small" href={`/recherche?q=${encodeURIComponent(tg.company)}`}>{t("Fiche entreprise")}</Link>
                <button className="btn small" onClick={recalc} disabled={!!jobId}><IconRefresh />{t("Recalculer")}</button>
                <a className="btn small" href={`/api/export/pptx?type=business&id=${tg.id}`}><IconDownload />{t("Business case")}</a>
              </div>
              {jobId && <JobPanel jobId={jobId} label={t("Évaluation en attente de Claude")} onDone={() => { setJobId(null); load(); onChanged?.(); }} />}
              {d.segments.length > 0 && (
                <p className="small">
                  {d.segments.map((s, i) => (
                    <span key={i} className={`badge ${s.type === "actuel" ? "turq" : "red"}`} style={{ marginRight: 6 }}>
                      {s.type === "actuel" ? t("Compte actuel CAT") : t("Compte cible CAT")} · {lang === "en" ? s.segmentEn : t(s.segment)}{s.kind === "approx" ? " ≈" : ""}
                    </span>
                  ))}
                </p>
              )}
              <section>
                <h3>{t("Synthèse")}</h3>
                {tg.assessed_at ? (
                  <>
                    <p>{tg.summary}</p>
                    {tg.angle && <p><strong>{t("Angle d'approche")} : </strong>{tg.angle}</p>}
                    <p className="small muted">{t("Évalué le")} {fmtDateTime(tg.assessed_at, lang)} · {t("Secteur")} : {tg.sector ? t(tg.sector) : "—"}</p>
                  </>
                ) : (
                  <p className="muted">{t("Pas encore évaluée par Claude. Les preuves ci-dessous sont déjà vérifiées automatiquement ; lancez « Recalculer » pour obtenir l'évaluation.")}</p>
                )}
                {tg.caps?.length > 0 && <div className="alert warn small">{tg.caps.map((c) => <div key={c}>{t(c)}</div>)}</div>}
                {tg.overlap === "approx" && <div className="alert warn small">{t("Rapprochement CRM approximatif")} : « {String(tg.cat_account)} ». {t("Vérifiez qu'il s'agit bien de la même entreprise.")}</div>}
              </section>
              <section>
                <h3>{t("Preuves")} ({d.evidence.length})</h3>
                {!d.evidence.length && <p className="muted">{t("Aucune preuve enregistrée.")}</p>}
                {d.evidence.map((e, i) => (
                  <div key={i} style={{ marginBottom: 10 }}>
                    <div className="row small" style={{ gap: 6 }}>
                      <strong>{e.competitor}</strong>
                      <span className={`badge ${e.verified ? "green" : "grey"}`}>{e.verified ? t("Extrait vérifié") : t("Non vérifié")}</span>
                      <span className="muted">{t(e.relation === "client" ? "Relation client" : e.relation === "signal_prospect" ? "Signal prospect" : e.relation === "partenaire" ? "Partenaire (exclu)" : "Simple citation")} · {e.strength} · {e.source} · {fmtDate(e.published_at, lang)}</span>
                    </div>
                    <blockquote className={`quote ${e.verified ? "ok" : ""}`}>« {e.quote} »</blockquote>
                    {e.url && <a className="small" href={e.url} target="_blank" rel="noopener noreferrer">{e.title ?? e.url} <IconExternal width={12} height={12} /></a>}
                  </div>
                ))}
              </section>
              {tg.reasoning && <section><h3>{t("Raisonnement")}</h3><p style={{ whiteSpace: "pre-wrap" }}>{tg.reasoning}</p></section>}
              <div className="cols-2">
                <section><h3>{t("Signaux")}</h3>{tg.signals?.length ? <ul>{tg.signals.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted small">—</p>}</section>
                <section><h3>{t("Actions")}</h3>{tg.actions?.length ? <ul>{tg.actions.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted small">—</p>}</section>
              </div>
              <section><h3>{t("Services CAT")}</h3><div className="chips">{tg.services?.length ? tg.services.map((s) => <span key={s} className="badge blue">{t(s)}</span>) : <span className="muted small">—</span>}</div></section>
              <section>
                <h3>{t("Décideurs à cibler")}</h3>
                <p className="small muted">{t("Liens de recherche LinkedIn et Sales Navigator : rien n'est aspiré.")}</p>
                <table className="table"><tbody>
                  {d.roles.map((r) => (
                    <tr key={r.label}>
                      <td>{t(r.label)}{r.fromAnalysis && <span className="small muted"> · {t("proposé par l'analyse")}</span>}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <a href={r.salesNav} target="_blank" rel="noopener noreferrer" className="small">Sales Navigator</a>{" · "}
                        <a href={r.linkedin} target="_blank" rel="noopener noreferrer" className="small">LinkedIn</a>
                      </td>
                    </tr>
                  ))}
                </tbody></table>
                {tg.registry?.dirigeants?.length ? (
                  <>
                    <h3 style={{ marginTop: 14 }}>{t("Dirigeants (registre)")}</h3>
                    <ul className="small">{tg.registry.dirigeants.slice(0, 8).map((g) => <li key={g.nom}>{g.nom}{g.qualite ? ` — ${g.qualite}` : ""}</li>)}</ul>
                  </>
                ) : null}
                {d.contacts.length > 0 && (
                  <>
                    <h3 style={{ marginTop: 14 }}>{t("Contacts CRM")}</h3>
                    <ul className="small">{d.contacts.map((c) => <li key={c.name}>{c.name}{c.title ? ` — ${c.title}` : ""}{c.email ? ` · ${c.email}` : ""}{c.mobile ? ` · ${c.mobile}` : ""}</li>)}</ul>
                  </>
                )}
              </section>
              {tg.registry && !tg.registry.not_found && (
                <section>
                  <h3>{t("Registre")}</h3>
                  <dl className="kv">
                    <dt>SIREN</dt><dd>{tg.registry.siren ?? "—"}</dd>
                    <dt>{t("Siège")}</dt><dd>{tg.registry.ville ?? "—"} {tg.registry.departement ? `(${tg.registry.departement})` : ""}</dd>
                    <dt>{t("Effectif")}</dt><dd>{tg.registry.effectif ?? "—"}</dd>
                    <dt>{t("Activité")}</dt><dd>{tg.registry.naf_label ?? "—"}</dd>
                  </dl>
                </section>
              )}
              <section>
                <h3>{t("Notes internes")}</h3>
                {d.notes.map((n, i) => <p key={i} className="small"><span className="muted">{fmtDate(n.created_at, lang)} — </span>{n.content}</p>)}
                <label htmlFor="drawer-note" className="sr-only">{t("Noter une information")}</label>
                <textarea id="drawer-note" className="input" rows={2} placeholder={t("Noter une information (contact, rendez-vous, contexte)…")} value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="row" style={{ marginTop: 6 }}>
                  <button className="btn small" onClick={addNote} disabled={!note.trim()}>{t("Enregistrer la note")}</button>
                  {d.notes.length > 0 && <span className="small muted">{t("Prise en compte à la prochaine analyse : pensez à « Recalculer ».")}</span>}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, fmtDateTime } from "./fetcher";
import { useT } from "./I18n";
import { driveCollection, type Progress } from "@/lib/collect-progress";
import type { SliceResult } from "@/lib/collection";

type Competitor = { id: string; name: string };
type Job = { id: string; created_at: string; kind: string; status: string; pages_count: number; cost_eur: number; max_pages: number; max_cost_eur: number; competitor_id: string | null; company_id: string | null };

const STATUS: Record<string, [string, string]> = { done: ["Terminée", "green"], partial: ["À reprendre", "ocher"], failed: ["Échec", "red"], running: ["En cours", "blue"], queued: ["En attente", "grey"] };
const STOP_MSG: Record<string, string> = {
  pages: "Le plafond de pages de cette collecte est atteint.",
  cost: "Le plafond de coût de cette collecte est atteint.",
  month: "Le plafond mensuel de dépense est atteint : la collecte reprendra après relèvement du plafond ou le mois prochain.",
};

export function CollectView() {
  const t = useT();
  const [competitors, setCompetitors] = useState<Competitor[] | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // id de la collecte en cours de pilotage
  const [progress, setProgress] = useState<Progress | null>(null);
  const [last, setLast] = useState<SliceResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cancelled = useRef(false);

  const load = useCallback(() => {
    api<{ jobs: Job[]; competitors: Competitor[] }>("/api/admin/collections")
      .then((r) => { setJobs(r.jobs); setCompetitors(r.competitors); setLoadErr(null); })
      .catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(); return () => { cancelled.current = true; }; }, [load]);

  const drive = async (jobId: string) => {
    setBusy(jobId); setErr(null); setLast(null); setProgress(null); cancelled.current = false;
    try {
      const final = await driveCollection(() => api<SliceResult>(`/api/admin/collections/${jobId}/run`, { method: "POST" }), {
        isCancelled: () => cancelled.current,
        onSlice: (r, p) => { setLast(r); setProgress(p); },
      });
      if (final) setLast(final);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); load(); }
  };

  const start = async () => {
    if (!selected) return;
    setErr(null);
    try {
      const { id } = await api<{ id: string }>("/api/admin/collections", { method: "POST", json: { competitor_id: selected } });
      await drive(id);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };

  const nameOf = (j: Job) => competitors?.find((c) => c.id === j.competitor_id)?.name ?? "—";

  return (
    <div className="grid-main">
      <div>
        <div className="card">
          <h2>{t("Rechercher les clients d'un concurrent")}</h2>
          <p className="muted">{t("Choisissez un concurrent : CATch cherche, lit et vérifie des pages publiques, puis propose des liens à valider. Vous pouvez quitter cet écran : la collecte est conservée et reprend là où elle s'est arrêtée.")}</p>
          {err && <div className="alert error" role="alert">{err}</div>}
          {competitors && competitors.length === 0 && (
            <div className="alert">{t("Aucun concurrent n'est enregistré.")} <Link href="/administration/concurrents">{t("Gérer les concurrents")}</Link></div>
          )}
          {competitors && competitors.length > 0 && (
            <>
              <div className="field">
                <label htmlFor="collect-competitor">{t("Concurrent")}</label>
                <select id="collect-competitor" className="input" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={!!busy}>
                  <option value="">{t("Choisir un concurrent…")}</option>
                  {competitors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <button className="btn primary" onClick={start} disabled={!selected || !!busy}>{busy ? t("Recherche en cours…") : t("Lancer la recherche")}</button>
            </>
          )}
          {!competitors && !loadErr && <><div className="skeleton" /><div className="skeleton" /></>}
        </div>

        {busy && (
          <div className="card" role="status" aria-live="polite" aria-busy="true">
            <h2>{t("Recherche en cours")}</h2>
            <div className="progress" aria-hidden="true"><span style={{ width: `${progress?.pct ?? 3}%` }} /></div>
            <p className="muted">{progress ? t("{d} pages traitées sur {n} trouvées.", { d: progress.done, n: progress.total }) : t("Recherche des pages à lire…")}</p>
            <button className="btn" onClick={() => { cancelled.current = true; }}>{t("Quitter et reprendre plus tard")}</button>
          </div>
        )}

        {!busy && last && <Outcome r={last} />}
      </div>

      <div className="card">
        <h2>{t("Collectes récentes")}</h2>
        {loadErr && <div className="alert error" role="alert">{loadErr} {t("Rechargez la page ou réessayez plus tard.")}</div>}
        {!competitors && !loadErr && <><div className="skeleton" /><div className="skeleton" /></>}
        {competitors && jobs.length === 0 && <p className="muted">{t("Aucune collecte pour l'instant. Choisissez un concurrent pour commencer.")}</p>}
        {jobs.length > 0 && (
          <table className="table">
            <thead><tr><th>{t("Date")}</th><th>{t("Concurrent")}</th><th>{t("Pages")}</th><th>{t("Coût")}</th><th>{t("Statut")}</th><th><span className="sr-only">{t("Action")}</span></th></tr></thead>
            <tbody>
              {jobs.map((j) => {
                const [label, tone] = STATUS[j.status] ?? [j.status, "grey"];
                return (
                  <tr key={j.id}>
                    <td>{fmtDateTime(j.created_at)}</td>
                    <td>{nameOf(j)}</td>
                    <td>{j.pages_count} / {j.max_pages}</td>
                    <td>{Number(j.cost_eur).toFixed(2)} €</td>
                    <td><span className={`badge ${tone}`}>{t(label)}</span></td>
                    <td>{(j.status === "partial" || j.status === "failed") && <button className="btn small" disabled={!!busy} onClick={() => drive(j.id)}>{t("Reprendre")}</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Outcome({ r }: { r: SliceResult }) {
  const t = useT();
  const stopMsg = r.stopped ? STOP_MSG[r.stopped] : r.halted ? "La collecte est suspendue : le service d'analyse ne répond pas. Réessayez plus tard." : null;
  if (r.status === "done") {
    return (
      <div className="card" role="status">
        <h2>{t("Recherche terminée")} <span className="badge green">{t("Terminée")}</span></h2>
        <p>{r.relationships > 0 ? t("{n} liens proposés, à valider avant tout usage commercial.", { n: r.relationships }) : t("Aucun lien trouvé avec une citation vérifiée : rien n'est proposé.")}</p>
        <p className="muted">{t("{p} pages lues · coût {c} €", { p: r.pages, c: r.costEur.toFixed(2) })}</p>
        {r.relationships > 0 && <Link className="btn primary" href="/liens">{t("Valider les liens")}</Link>}
        <Issues r={r} />
      </div>
    );
  }
  return (
    <div className="card" role="status">
      <h2>{t("Recherche interrompue")} <span className="badge ocher">{t("À reprendre")}</span></h2>
      <div className="alert">{stopMsg ? t(stopMsg) : t("La recherche s'est arrêtée avant la fin. Elle peut être reprise depuis la liste des collectes.")}</div>
      <p className="muted">{t("{p} pages lues · coût {c} € · {n} pages restantes", { p: r.pages, c: r.costEur.toFixed(2), n: r.remaining })}</p>
      <Issues r={r} />
    </div>
  );
}

function Issues({ r }: { r: SliceResult }) {
  const t = useT();
  if (r.issues.length === 0) return null;
  return (
    <details>
      <summary>{t("Détail des pages écartées ou ignorées")} ({r.issues.length})</summary>
      <ul>{r.issues.slice(-50).map((i, k) => <li key={k}>{i.url ? `${i.url} — ` : ""}{i.motif}</li>)}</ul>
    </details>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { ConfirmJobs } from "./ConfirmJobs";
import { QueueProgress } from "./QueueProgress";
import { IconPlus, IconTrash } from "./Icons";

type Comp = { id: string; name: string; website: string | null; documents: number; pending: number; mentions: number; verified: number; last_collected_at: string | null };
type Task = { type: string; label: string; param: string };

const SUGGESTED = [
  ["DISTRIBIKE", "distribike.fr"], ["CEVA Logistics", "cevalogistics.com"], ["TW Group", ""], ["XPO", "xpo.com"], ["Transport Caillot", "transports-caillot.fr"],
  ["Geodis", "geodis.com"], ["Groupe Sterne", "sterne.fr"], ["Chronopost", "chronopost.fr"], ["Kuehne+Nagel", "kuehne-nagel.com"], ["FedEx", "fedex.com"], ["DHL", "dhl.com"], ["DSV", "dsv.com"], ["Heppner", "heppner-group.com"],
];

export function CompetitorsView() {
  const t = useT();
  const lang = useLang();
  const [list, setList] = useState<Comp[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const [collect, setCollect] = useState<{ running: boolean; done: number; total: number; log: string[] } | null>(null);
  const [confirm, setConfirm] = useState<{ step: "extract" | "evaluate"; count: number; what: string; empty: string } | null>(null);
  const [queueTotal, setQueueTotal] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<{ competitors: Comp[] }>("/api/competitors").then((r) => setList(r.competitors)).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  // Affiche la file existante dès l'ouverture (tâches créées lors d'une visite précédente).
  useEffect(() => {
    api<{ queue: { en_attente: number; en_cours: number } }>("/api/ai/jobs?limit=1")
      .then((r) => { const left = r.queue.en_attente + r.queue.en_cours; if (left > 0) setQueueTotal((x) => Math.max(x, left)); })
      .catch(() => {});
  }, []);

  const add = async (n = name, s = site) => {
    setErr(null);
    try {
      await api("/api/competitors", { method: "POST", json: { name: n, website: s } });
      setName(""); setSite("");
      load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const remove = async (c: Comp) => {
    if (!window.confirm(t("Supprimer {name} ? Ses documents et mentions seront purgés et son nom retiré des entreprises identifiées.", { name: c.name }))) return;
    await api(`/api/competitors/${c.id}`, { method: "DELETE" });
    load();
  };

  /** Collecte par lots depuis le navigateur : chaque appel serveur dure moins de 60 s. */
  const runCollect = async (targets: Comp[]) => {
    const log: string[] = [];
    setCollect({ running: true, done: 0, total: 0, log });
    const plans: { c: Comp; tasks: Task[] }[] = [];
    for (const c of targets) {
      try {
        const r = await api<{ tasks: Task[] }>("/api/collect/plan", { method: "POST", json: { competitor_id: c.id } });
        plans.push({ c, tasks: r.tasks });
        log.unshift(`${c.name} : ${r.tasks.length} ${t("sources à collecter")}`);
      } catch (e) { log.unshift(`${c.name} : ${e instanceof Error ? e.message : "erreur"}`); }
      setCollect({ running: true, done: 0, total: 0, log: [...log] });
    }
    const total = plans.reduce((a, p) => a + p.tasks.length, 0);
    let done = 0;
    for (const { c, tasks } of plans) {
      for (const task of tasks) {
        try {
          const r = await api<{ log: string[] }>("/api/collect/run", { method: "POST", json: { competitor_id: c.id, task } });
          log.unshift(...r.log.map((l) => `${c.name} — ${l}`).reverse());
        } catch (e) { log.unshift(`${c.name} — ${task.label} : ${e instanceof Error ? e.message : "erreur"}`); }
        done++;
        setCollect({ running: true, done, total, log: log.slice(0, 300) });
      }
    }
    setCollect({ running: false, done, total, log: [t("Collecte terminée."), ...log].slice(0, 300) });
    load();
  };

  const estimate = async (step: "extract" | "evaluate") => {
    setErr(null);
    try {
      const r = await api<{ tasks: number; documents?: number }>(`/api/analyze?step=${step}`);
      setConfirm({
        step,
        count: r.tasks,
        what: step === "extract" ? t("Extraction des entreprises citées dans {d} document(s) non encore analysé(s), par lots de 5 (modèle léger).", { d: r.documents ?? 0 }) : t("Évaluation des entreprises dont les preuves, les notes ou le profil CAT ont changé (modèle plus capable)."),
        empty: step === "extract"
          ? t("Tous les documents non analysés sont déjà dans la file IA. Ils attendent d'être traités par le poste Claude (ou en mode manuel depuis Paramètres) : inutile de relancer.")
          : t("Aucune entreprise à évaluer pour l'instant. Les entreprises apparaissent une fois l'extraction des mentions (étape 2) traitée par le poste Claude."),
      });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const launch = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await api<{ created: number }>("/api/analyze", { method: "POST", json: { step: confirm.step, confirm: true } });
      setQueueTotal((x) => x + r.created);
      setConfirm(null);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const pending = (list ?? []).reduce((a, c) => a + c.pending, 0);
  return (
    <>
      {err && <div className="alert error">{err}</div>}
      <div className="grid-main">
        <div>
          <div className="card flush">
            <div className="card-head"><h2>{t("Concurrents suivis")}</h2><span className="small muted">{list?.length ?? 0}</span></div>
            {!list ? <div style={{ padding: 18 }}><div className="skeleton" /><div className="skeleton" /></div> : !list.length ? (
              <div className="empty"><strong>{t("Aucun concurrent suivi.")}</strong>{t("Ajoutez-en un à droite, ou reprenez la liste suggérée.")}</div>
            ) : (
              <div className="table-wrap" style={{ marginTop: 10 }}>
                <table className="table">
                  <thead><tr><th>{t("Concurrent")}</th><th className="num">{t("Documents")}</th><th className="num">{t("À analyser")}</th><th className="num">{t("Clients / signaux")}</th><th className="num">{t("Vérifiés")}</th><th>{t("Dernière collecte")}</th><th /></tr></thead>
                  <tbody>{list.map((c) => (
                    <tr key={c.id}>
                      <td><Link className="company" href={`/concurrents/${c.id}`}>{c.name}</Link><div className="small muted">{c.website?.replace(/^https?:\/\//, "") ?? t("pas de site")}</div></td>
                      <td className="num">{c.documents}</td><td className="num">{c.pending}</td><td className="num">{c.mentions}</td><td className="num">{c.verified}</td>
                      <td className="small">{c.last_collected_at ? fmtDateTime(c.last_collected_at, lang) : "—"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button className="btn ghost small" onClick={() => runCollect([c])} disabled={collect?.running}>{t("Collecter")}</button>
                        <button className="icon-btn" aria-label={t("Supprimer {name}", { name: c.name })} onClick={() => remove(c)}><IconTrash /></button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2>{t("Collecter puis analyser")}</h2>
            <p className="small muted">{t("La collecte (sans IA) lit les sites, la presse sectorielle, Google Actualités, BOAMP, TED, les offres d'emploi et les salons. LinkedIn n'est jamais aspiré. L'analyse crée ensuite des tâches pour Claude.")}</p>
            <div className="row">
              <button className="btn primary" disabled={!list?.length || collect?.running} onClick={() => list && runCollect(list)}>{t("1. Collecter tous les concurrents")}</button>
              <button className="btn" disabled={!pending} onClick={() => estimate("extract")}>{t("2. Extraire les mentions")} {pending ? `(${pending} doc.)` : ""}</button>
              <button className="btn" onClick={() => estimate("evaluate")}>{t("3. Évaluer les entreprises")}</button>
            </div>
            {collect && (
              <div style={{ marginTop: 14 }}>
                <div className="row between small"><span>{collect.running ? t("Collecte en cours…") : t("Collecte terminée.")}</span><span className="mono">{collect.done} / {collect.total}</span></div>
                <div className="progress" style={{ margin: "6px 0 8px" }}><span style={{ width: `${collect.total ? (collect.done / collect.total) * 100 : 5}%` }} /></div>
                <div className="log" aria-live="polite">{collect.log.join("\n")}</div>
              </div>
            )}
            {queueTotal > 0 && <div style={{ marginTop: 14 }}><QueueProgress total={queueTotal} onIdle={() => { load(); }} /></div>}
          </div>
        </div>
        <aside>
          <div className="card">
            <h2>{t("Ajouter un concurrent")}</h2>
            <form onSubmit={(e) => { e.preventDefault(); add(); }}>
              <div className="field"><label htmlFor="c-name">{t("Nom")}</label><input id="c-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
              <div className="field"><label htmlFor="c-site">{t("Site web")}</label><input id="c-site" className="input" value={site} placeholder="exemple.fr" onChange={(e) => setSite(e.target.value)} /></div>
              <button className="btn primary" disabled={!name.trim()}><IconPlus />{t("Ajouter")}</button>
            </form>
          </div>
          <div className="card">
            <h3>{t("Suggestions")}</h3>
            <div className="chips">
              {SUGGESTED.filter(([n]) => !(list ?? []).some((c) => c.name.toLowerCase() === n.toLowerCase())).map(([n, s]) => (
                <button key={n} className="chip" onClick={() => add(n, s)}>+ {n}</button>
              ))}
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>{t("Vérifiez l'adresse du site après ajout.")}</p>
          </div>
        </aside>
      </div>
      {confirm && <ConfirmJobs count={confirm.count} what={confirm.what} empty={confirm.empty} busy={busy} onCancel={() => setConfirm(null)} onConfirm={launch} />}
    </>
  );
}

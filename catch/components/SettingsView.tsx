"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { api, copyText, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { JobStatusBadge } from "./Badges";
import { ManualMode } from "./JobPanel";
import { IconCopy, IconRefresh } from "./Icons";

type Settings = {
  env: { key: string; configured: boolean; required: boolean }[];
  mailConfigured: boolean;
  profile: string; defaultProfile: string; clients: string[];
  workerToken: { created_at: string; by: string } | null;
  queue: { en_attente: number; en_cours: number; erreur: number };
  worker: { connected: boolean; last_seen: string | null; info: { version?: string; host?: string } | null };
  user: { email: string; name: string | null };
};
type Job = { id: string; kind: string; subject: string | null; status: string; error: string | null; created_at: string; attempts: number };
const KIND: Record<string, string> = { extraire_mentions: "Extraction des mentions", evaluer_entreprise: "Évaluation d'entreprise", synthese_concurrent: "Synthèse concurrent", plan_prospection: "Plan de prospection", chat: "Assistant" };

export function SettingsView() {
  const t = useT();
  const lang = useLang();
  const [s, setS] = useState<Settings | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [profile, setProfile] = useState("");
  const [clients, setClients] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [openJob, setOpenJob] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Settings>("/api/settings").then((r) => { setS(r); setProfile(r.profile); setClients(r.clients.join("\n")); }).catch((e) => setMsg(e.message));
    api<{ jobs: Job[] }>("/api/ai/jobs?limit=40").then((r) => setJobs(r.jobs)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    await api("/api/settings", { method: "PUT", json: { profile, clients: clients.split("\n").map((x) => x.trim()).filter(Boolean) } });
    setMsg(t("Paramètres enregistrés. Les évaluations concernées seront recalculées à la prochaine analyse."));
  };
  const genToken = async () => {
    if (s?.workerToken && !window.confirm(t("Régénérer le jeton ? L'ancien jeton généré cessera de fonctionner sur le poste Claude."))) return;
    const r = await api<{ token: string }>("/api/settings/worker-token", { method: "POST" });
    setToken(r.token);
    load();
  };
  const retry = async () => { const r = await api<{ retried: number }>("/api/ai/retry", { method: "POST", json: {} }); setMsg(t("{n} tâche(s) relancée(s).", { n: r.retried })); load(); };
  const setLang = async (l: string) => { await api("/api/lang", { method: "POST", json: { lang: l } }); window.location.reload(); };

  if (!s) return msg ? <div className="alert error">{msg}</div> : <div className="card"><div className="skeleton" /><div className="skeleton" /></div>;
  return (
    <>
      {msg && <div className="alert ok" role="status">{msg}</div>}
      <div className="grid-main">
        <div>
          <div className="card">
            <div className="card-head"><h2>{t("Poste Claude")}</h2><span className="row small"><span className={`dot ${s.worker.connected ? "on" : "off"}`} />{s.worker.connected ? t("Connecté") : t("Déconnecté")}</span></div>
            <p className="small muted">{t("L'application ne contient aucune IA : Claude traite les tâches sur votre abonnement, via le script worker/ lancé sur votre ordinateur (claude login), ou en mode manuel dans claude.ai.")}</p>
            <dl className="kv">
              <dt>{t("Dernière activité")}</dt><dd>{s.worker.last_seen ? fmtDateTime(s.worker.last_seen, lang) : t("jamais")}{s.worker.info?.host ? ` · ${s.worker.info.host}` : ""}</dd>
              <dt>{t("Tâches en attente")}</dt><dd className="mono">{s.queue.en_attente + s.queue.en_cours}</dd>
              <dt>{t("Tâches en erreur")}</dt><dd className="mono">{s.queue.erreur}</dd>
              <dt>{t("Jeton du poste")}</dt><dd>{s.env.find((e) => e.key === "WORKER_TOKEN")?.configured ? t("WORKER_TOKEN configuré (Vercel)") : ""}{s.workerToken ? ` ${t("Jeton généré le")} ${fmtDateTime(s.workerToken.created_at, lang)}` : !s.env.find((e) => e.key === "WORKER_TOKEN")?.configured ? t("Aucun jeton") : ""}</dd>
            </dl>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" onClick={genToken}>{s.workerToken ? t("Régénérer le jeton") : t("Générer un jeton")}</button>
              <button className="btn" onClick={retry} disabled={!s.queue.erreur}><IconRefresh />{t("Relancer les tâches en erreur")}</button>
            </div>
            {token && (
              <div className="alert warn" style={{ marginTop: 12 }}>
                <strong>{t("Copiez ce jeton maintenant : il ne sera plus jamais affiché.")}</strong>
                <p className="small">{t("Collez-le dans le fichier .env du dossier worker/ (WORKER_TOKEN=…), sur votre ordinateur. Ne le collez jamais dans une conversation.")}</p>
                <button className="btn small" onClick={async () => { setCopied(await copyText(token)); }}><IconCopy />{copied ? t("Jeton copié") : t("Copier le jeton")}</button>
                <button className="btn ghost small" onClick={() => setToken(null)}>{t("Masquer")}</button>
              </div>
            )}
          </div>

          <div className="card flush">
            <div className="card-head"><h2>{t("File des tâches IA")}</h2><button className="btn ghost small" onClick={load}><IconRefresh />{t("Actualiser")}</button></div>
            {!jobs.length ? <div className="empty">{t("Aucune tâche.")}</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>{t("Tâche")}</th><th>{t("État")}</th><th>{t("Créée")}</th><th /></tr></thead>
                <tbody>{jobs.map((j) => (
                  <Fragment key={j.id}>
                    <tr>
                      <td><strong>{t(KIND[j.kind] ?? j.kind)}</strong><div className="small muted">{j.subject}</div>{j.error && <div className="small" style={{ color: "var(--red-text)" }}>{j.error}</div>}</td>
                      <td><JobStatusBadge status={j.status} /></td>
                      <td className="small">{fmtDateTime(j.created_at, lang)}</td>
                      <td>{j.status !== "terminee" && <button className="btn ghost small" onClick={() => setOpenJob(openJob === j.id ? null : j.id)}>{t("Mode manuel")}</button>}</td>
                    </tr>
                    {openJob === j.id && <tr><td colSpan={4}><ManualMode jobId={j.id} onSubmitted={() => { setOpenJob(null); load(); }} /></td></tr>}
                  </Fragment>
                ))}</tbody>
              </table>
            )}
          </div>

          <div className="card">
            <h2>{t("Profil CAT transmis à l'IA")}</h2>
            <p className="small muted">{t("Contexte utilisé par Claude pour évaluer les entreprises. Le modifier invalide le cache des évaluations.")}</p>
            <label htmlFor="profile" className="sr-only">{t("Profil CAT")}</label>
            <textarea id="profile" className="input" rows={8} value={profile} onChange={(e) => setProfile(e.target.value)} />
            <div className="row" style={{ marginTop: 8 }}><button className="btn ghost small" onClick={() => setProfile(s.defaultProfile)}>{t("Rétablir le profil par défaut")}</button></div>
            <h2 style={{ marginTop: 18 }}>{t("Clients CAT supplémentaires")}</h2>
            <p className="small muted">{t("Un nom par ligne : comptes clients absents de l'export CRM. Ils sont traités comme « Client CAT » au rapprochement.")}</p>
            <label htmlFor="clients" className="sr-only">{t("Clients CAT supplémentaires")}</label>
            <textarea id="clients" className="input" rows={5} value={clients} onChange={(e) => setClients(e.target.value)} />
            <button className="btn primary" style={{ marginTop: 10 }} onClick={save}>{t("Enregistrer")}</button>
          </div>
        </div>
        <aside>
          <div className="card">
            <h3>{t("Clés et configuration")}</h3>
            <ul className="list">{s.env.map((e) => (
              <li key={e.key} className="list-item small">
                <code>{e.key}</code>
                <span className={`badge ${e.configured ? "green" : e.required ? "red" : "grey"}`}>{e.configured ? t("configurée") : t("manquante")}</span>
              </li>
            ))}</ul>
            {!s.mailConfigured && <p className="small muted" style={{ marginTop: 8 }}>{t("Sans RESEND_API_KEY et MAIL_FROM, « Mot de passe oublié » est indisponible.")}</p>}
            <p className="small muted">{t("Les valeurs ne sont jamais affichées. Elles se règlent dans Vercel → Settings → Environment Variables.")}</p>
          </div>
          <div className="card">
            <h3>{t("Langue")}</h3>
            <div className="seg" role="group" aria-label={t("Langue")}>
              <button aria-pressed={lang === "fr"} onClick={() => setLang("fr")}>Français</button>
              <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
            </div>
          </div>
          <div className="card">
            <h3>{t("Compte connecté")}</h3>
            <p className="small">{s.user.name ?? ""} {s.user.email}</p>
          </div>
        </aside>
      </div>
    </>
  );
}

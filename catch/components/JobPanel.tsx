"use client";
import { useState } from "react";
import { useJob, type JobView } from "./useJob";
import { api, copyText } from "./fetcher";
import { useT } from "./I18n";
import { JobStatusBadge } from "./Badges";
import { IconCopy } from "./Icons";

/** Suivi d'une tâche IA : états, poste Claude déconnecté, mode manuel (copier le prompt / coller la réponse). */
export function JobPanel({ jobId, onDone, compact, label }: { jobId: string; onDone?: (job: JobView) => void; compact?: boolean; label?: string }) {
  const t = useT();
  const { job, worker, timedOut, error, restart } = useJob(jobId, onDone);
  const [manual, setManual] = useState(false);
  const status = job?.status ?? "en_attente";
  if (status === "terminee") return null;
  const offline = worker && !worker.connected;
  const showManual = manual || offline || timedOut || status === "erreur";
  return (
    <div className="alert" role="status" aria-live="polite">
      <div className="row between">
        <div className="row">
          <JobStatusBadge status={status} />
          <span>{label ?? (status === "en_cours" ? t("Claude traite la demande…") : t("En attente de Claude"))}</span>
        </div>
        {!showManual && <button className="btn ghost small" onClick={() => setManual(true)}>{t("Mode manuel")}</button>}
      </div>
      {offline && status === "en_attente" && <p className="small muted" style={{ marginTop: 8 }}>{t("Poste Claude déconnecté : utilisez le mode manuel ci-dessous (claude.ai, votre abonnement) ou lancez le poste Claude.")}</p>}
      {timedOut && <p className="small" style={{ marginTop: 8 }}>{t("Pas de réponse après 3 minutes. Le poste Claude est peut-être arrêté : utilisez le mode manuel ou réessayez plus tard.")} <button className="btn ghost small" onClick={restart}>{t("Réessayer")}</button></p>}
      {status === "erreur" && <p className="small" style={{ marginTop: 8, color: "var(--red-text)" }}>{job?.error ?? t("Erreur")}</p>}
      {status === "erreur" && <RetryButton id={jobId} onRetried={restart} />}
      {error && <p className="small" style={{ color: "var(--red-text)" }}>{error}</p>}
      {showManual && <ManualMode jobId={jobId} compact={compact} onSubmitted={restart} />}
    </div>
  );
}

function RetryButton({ id, onRetried }: { id: string; onRetried: () => void }) {
  const t = useT();
  return <button className="btn small" style={{ marginTop: 6 }} onClick={async () => { await api("/api/ai/retry", { method: "POST", json: { ids: [id] } }); onRetried(); }}>{t("Réessayer")}</button>;
}

export function ManualMode({ jobId, onSubmitted, compact }: { jobId: string; onSubmitted?: () => void; compact?: boolean }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const copy = async () => {
    const r = await api<{ prompt: string }>(`/api/ai/jobs/${jobId}?prompt=1`);
    setCopied(await copyText(r.prompt));
  };
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/ai/jobs/${jobId}/manual`, { method: "POST", json: { text } });
      setText("");
      onSubmitted?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ marginTop: 10 }}>
      {!compact && <p className="small muted">{t("1. Copiez le prompt et collez-le dans une conversation claude.ai. 2. Collez ici l'objet JSON renvoyé par Claude : il sera vérifié avant enregistrement.")}</p>}
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="btn small" onClick={copy}><IconCopy />{copied ? t("Prompt copié") : t("Copier le prompt")}</button>
      </div>
      <label htmlFor={`paste-${jobId}`}>{t("Coller la réponse de Claude")}</label>
      <textarea id={`paste-${jobId}`} className="input" rows={compact ? 3 : 5} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"…": "…"}' />
      {err && <p className="small" style={{ color: "var(--red-text)", marginTop: 6 }}>{err}</p>}
      <button className="btn primary small" style={{ marginTop: 8 }} disabled={!text.trim() || busy} onClick={submit}>{busy ? t("Vérification…") : t("Valider la réponse")}</button>
    </div>
  );
}

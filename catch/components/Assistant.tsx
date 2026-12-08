"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api, copyText, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { useJob, type WorkerView } from "./useJob";
import { IconChat, IconClose, IconCopy } from "./Icons";
import { ManualMode } from "./JobPanel";

type Msg = { role: "user" | "assistant"; content: string };
type Note = { id: string; subject: string | null; content: string; created_at: string };

/** Assistant IA : bulle flottante, onglets Discussion / Notes. La discussion crée une tâche « chat ». */
export function Assistant() {
  const t = useT();
  const lang = useLang();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "notes">("chat");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [worker, setWorker] = useState<WorkerView | null>(null);
  const [copied, setCopied] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [note, setNote] = useState({ subject: "", content: "" });
  const [banner, setBanner] = useState<string | null>(null);
  const { job, timedOut } = useJob(jobId, (j) => {
    const r = j.result as { answer: string; executed?: string[] };
    setMsgs((m) => [...m, { role: "assistant", content: r.answer + (r.executed?.length ? `\n\n✓ ${r.executed.join("\n✓ ")}` : "") }]);
    if (r.executed?.length) setBanner(t("Les notes et clients déclarés seront pris en compte à la prochaine analyse. Pensez à recalculer les entreprises concernées."));
    setJobId(null);
  });

  useEffect(() => {
    if (!open) return;
    api<{ worker: WorkerView }>("/api/ai/jobs?limit=1").then((r) => setWorker(r.worker)).catch(() => {});
    if (tab === "notes") api<{ notes: Note[] }>("/api/notes").then((r) => setNotes(r.notes)).catch(() => {});
  }, [open, tab]);

  if (path === "/login") return null;

  const ask = async () => {
    const question = q.trim();
    if (!question || jobId) return;
    setMsgs((m) => [...m, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await api<{ job_id: string; worker: WorkerView }>("/api/assistant", { method: "POST", json: { question, history: msgs } });
      setWorker(r.worker);
      setJobId(r.job_id);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: e instanceof Error ? e.message : String(e) }]);
    }
  };
  const copyContext = async () => {
    const r = await api<{ text: string }>("/api/assistant/context", { method: "POST", json: { question: q || msgs.filter((m) => m.role === "user").slice(-1)[0]?.content, history: msgs } });
    setCopied(await copyText(r.text));
  };
  const saveNote = async () => {
    if (!note.content.trim()) return;
    await api("/api/notes", { method: "POST", json: { subject: note.subject, content: note.content, scope: note.subject ? "entreprise" : "general" } });
    setNote({ subject: "", content: "" });
    setBanner(t("Note enregistrée : elle sera prise en compte à la prochaine analyse. Recalculez l'entreprise concernée pour l'intégrer."));
    setNotes((await api<{ notes: Note[] }>("/api/notes")).notes);
  };
  const offline = worker && !worker.connected;

  return (
    <>
      <button className="bubble-btn" aria-label={open ? t("Fermer l'assistant") : t("Ouvrir l'assistant")} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <IconClose /> : <IconChat />}
      </button>
      {open && (
        <section className="bubble-panel" aria-label={t("Assistant")}>
          <div className="tabs" role="tablist">
            <button className="tab" role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>{t("Discussion")}</button>
            <button className="tab" role="tab" aria-selected={tab === "notes"} onClick={() => setTab("notes")}>{t("Notes")}</button>
            <span style={{ marginLeft: "auto", alignSelf: "center" }} className="small muted">
              <span className={`dot ${worker?.connected ? "on" : "off"}`} /> {worker?.connected ? t("Poste Claude connecté") : t("Poste Claude déconnecté")}
            </span>
          </div>
          <div className="bubble-body">
            {banner && <div className="alert ok small">{banner}</div>}
            {tab === "chat" ? (
              <>
                {!msgs.length && (
                  <div className="small muted">
                    <p>{t("Posez une question sur la veille : « Quels clients communs avec Geodis sont prioritaires ? », « Ajoute une note sur Stellantis : RDV prévu en janvier ».")}</p>
                    <p>{t("L'assistant s'appuie uniquement sur les données de CATch et n'invente aucun chiffre.")}</p>
                  </div>
                )}
                {msgs.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.content}</div>)}
                {jobId && (
                  <div className="msg assistant">
                    {job?.status === "en_cours" ? t("Claude rédige la réponse…") : t("En attente de Claude (10 à 40 s si le poste Claude est connecté)…")}
                    {(offline || timedOut || job?.status === "erreur") && <ManualMode jobId={jobId} compact />}
                  </div>
                )}
                {offline && !jobId && (
                  <div className="alert warn small">
                    <strong>{t("Poste Claude déconnecté")}</strong>
                    <p style={{ margin: "4px 0 8px" }}>{t("Copiez le contexte (question + données utiles) et poursuivez dans claude.ai avec votre abonnement.")}</p>
                    <button className="btn small" onClick={copyContext}><IconCopy />{copied ? t("Contexte copié") : t("Copier le contexte pour Claude")}</button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="note-subj">{t("Entreprise ou sujet (facultatif)")}</label>
                  <input id="note-subj" className="input" value={note.subject} onChange={(e) => setNote({ ...note, subject: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="note-body">{t("Note interne")}</label>
                  <textarea id="note-body" className="input" rows={3} value={note.content} onChange={(e) => setNote({ ...note, content: e.target.value })} />
                </div>
                <button className="btn primary small" onClick={saveNote} disabled={!note.content.trim()}>{t("Enregistrer la note")}</button>
                <ul className="list" style={{ marginTop: 12 }}>
                  {notes.map((n) => (
                    <li key={n.id}>
                      <div className="small muted">{n.subject ?? t("Général")} · {fmtDateTime(n.created_at, lang)}</div>
                      <div className="small">{n.content}</div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {tab === "chat" && (
            <div className="bubble-foot">
              <label htmlFor="ask" className="sr-only">{t("Votre question")}</label>
              <input id="ask" className="input" value={q} placeholder={t("Votre question…")} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask()} />
              <button className="btn primary" onClick={ask} disabled={!q.trim() || !!jobId}>{t("Envoyer")}</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}

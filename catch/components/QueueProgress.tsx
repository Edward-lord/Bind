"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./fetcher";
import { useT } from "./I18n";

type Q = { en_attente: number; en_cours: number; erreur: number };

/** Barre de progression qui suit la file de tâches IA. */
export function QueueProgress({ total, onIdle }: { total: number; onIdle?: () => void }) {
  const t = useT();
  const [q, setQ] = useState<Q | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    let stop = false;
    const poll = async () => {
      try {
        const r = await api<{ queue: Q; worker: { connected: boolean } }>("/api/ai/jobs?limit=1");
        if (stop) return;
        setQ(r.queue);
        setConnected(r.worker.connected);
        if (r.queue.en_attente + r.queue.en_cours === 0) { onIdle?.(); return; }
      } catch { /* réessai */ }
      if (!stop) setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);
  if (!q) return null;
  const left = q.en_attente + q.en_cours;
  const done = Math.max(0, total - left);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row between small">
        <span>{t("File IA")} : {left} {t("en attente")}{q.erreur ? ` · ${q.erreur} ${t("en erreur")}` : ""}</span>
        {connected && <span className="muted">{t("Poste Claude connecté")}</span>}
      </div>
      {connected === false && left > 0 && (
        <div className="alert warn">
          <strong>{t("Aucun poste Claude n'est connecté : les tâches restent en attente.")}</strong>{" "}
          {t("CATch n'appelle aucune IA lui-même. Lancez le poste Claude sur un ordinateur où Claude Code est connecté (dossier worker, voir son README), avec le jeton généré dans Paramètres. Vous pouvez aussi traiter une tâche à la main en mode manuel.")}{" "}
          <Link href="/parametres">{t("Ouvrir Paramètres")}</Link>
        </div>
      )}
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${total ? Math.min(100, (done / total) * 100) : 100}%` }} /></div>
    </div>
  );
}

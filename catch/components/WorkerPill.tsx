"use client";
import { useEffect, useState } from "react";
import { api, fmtDateTime } from "./fetcher";
import { useT } from "./I18n";

/** Pastille d'état du poste Claude (connecté / déconnecté, dernière activité), rafraîchie toutes les 30 s. */
export function WorkerPill({ initial, lang }: { initial: { connected: boolean; last_seen: string | null }; lang: string }) {
  const t = useT();
  const [w, setW] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<{ worker: typeof initial }>("/api/ai/jobs?limit=1").then((r) => setW(r.worker)).catch(() => {}), 30_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div>
      <div className="row" style={{ gap: 8 }}>
        <span className={`dot ${w.connected ? "on" : "off"}`} aria-hidden="true" />
        <strong>{w.connected ? t("Poste Claude connecté") : t("Poste Claude déconnecté")}</strong>
      </div>
      <div className="l small muted">{t("Dernière activité")} : {w.last_seen ? fmtDateTime(w.last_seen, lang) : t("jamais")}</div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDate } from "./fetcher";
import { useT } from "./I18n";
import { STATUSES, STATUS_LABEL, type ActionStatus, type ActionView } from "@/lib/actions";

export function ActionsView() {
  const t = useT();
  const [items, setItems] = useState<ActionView[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<{ actions: ActionView[] }>("/api/actions").then((d) => setItems(d.actions)).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { load(); }, [load]);
  const setStatus = async (id: string, status: ActionStatus) => {
    setErr(null);
    try { await api(`/api/actions/${id}`, { method: "PATCH", json: { status } }); load(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  if (!items && !err) return <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>;
  return (
    <div>
      {err && <div className="alert error" role="alert">{err}</div>}
      {items?.length === 0 && <div className="card"><p className="muted">{t("Aucune action pour l'instant. Créez-en une depuis une fiche entreprise.")}</p></div>}
      {items?.map((a) => (
        <article className="card" key={a.id}>
          <h2><Link href={`/entreprises/${a.companyId}`}>{a.companyName}</Link> — {a.title} {a.overdue && <span className="badge red">{t("En retard")}</span>}</h2>
          <p className="muted">{t("Échéance")} : {fmtDate(a.dueDate)}{a.followUp ? ` · ${a.followUp}` : ""}</p>
          <label htmlFor={`st-${a.id}`} className="sr-only">{t("Statut")}</label>
          <select id={`st-${a.id}`} className="input" value={a.status} onChange={(e) => setStatus(a.id, e.target.value as ActionStatus)}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(STATUS_LABEL[s])}</option>)}
          </select>
        </article>
      ))}
    </div>
  );
}

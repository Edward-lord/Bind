"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, fmtDate } from "./fetcher";
import { useLang, useT } from "./I18n";
import { SIGNAL_KINDS, SIGNAL_LABEL, type SignalKind } from "@/lib/signals";
import { IconExternal, IconRefresh } from "./Icons";

type S = { id: string; competitor_id: string; competitor_name: string; kind: SignalKind; title: string; url: string; source: string | null; published_at: string | null; seen: boolean };

export function SignalsView() {
  const t = useT();
  const lang = useLang();
  const [rows, setRows] = useState<S[] | null>(null);
  const [comps, setComps] = useState<{ id: string; name: string }[]>([]);
  const [kind, setKind] = useState("");
  const [comp, setComp] = useState("");
  const [run, setRun] = useState<{ running: boolean; done: number; total: number; log: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => api<{ signals: S[]; competitors: { id: string; name: string }[] }>("/api/signals").then((r) => { setRows(r.signals); setComps(r.competitors); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  /** Recherche manuelle, par lots de 3 concurrents (chaque appel < 60 s). */
  const search = async () => {
    let offset: number | null = 0;
    const log: string[] = [];
    let total = comps.length, inserted = 0;
    setRun({ running: true, done: 0, total, log });
    while (offset !== null) {
      try {
        const r: { inserted: number; log: string[]; next: number | null; total: number } = await api("/api/signals/search", { method: "POST", json: { offset } });
        inserted += r.inserted; total = r.total;
        log.unshift(...r.log);
        offset = r.next;
        setRun({ running: offset !== null, done: offset ?? total, total, log: [...log] });
      } catch (e) {
        log.unshift(e instanceof Error ? e.message : String(e));
        setRun({ running: false, done: total, total, log: [...log] });
        break;
      }
    }
    log.unshift(t("{n} nouveau(x) signal(aux).", { n: inserted }));
    setRun({ running: false, done: total, total, log: [...log] });
    load();
  };
  const markAll = async () => { await api("/api/signals/seen", { method: "POST", json: { all: true } }); load(); };
  const markOne = async (id: string) => { await api("/api/signals/seen", { method: "POST", json: { ids: [id] } }); setRows((r) => r?.map((x) => (x.id === id ? { ...x, seen: true } : x)) ?? r); };

  const filtered = useMemo(() => (rows ?? []).filter((s) => (!kind || s.kind === kind) && (!comp || s.competitor_id === comp)), [rows, kind, comp]);
  const unseen = (rows ?? []).filter((s) => !s.seen).length;
  return (
    <>
      {err && <div className="alert error">{err}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row between">
          <div className="row">
            <button className="btn primary" onClick={search} disabled={run?.running || !comps.length}><IconRefresh />{t("Rechercher de nouveaux signaux")}</button>
            <button className="btn" onClick={markAll} disabled={!unseen}>{t("Tout marquer comme vu")}</button>
          </div>
          <span className="small muted">{t("Google Actualités, France, 90 jours. Recherche lancée à la main.")}</span>
        </div>
        {!comps.length && <p className="small muted" style={{ marginTop: 8 }}>{t("Ajoutez d'abord des concurrents.")}</p>}
        {run && (
          <div style={{ marginTop: 12 }}>
            <div className="progress" style={{ marginBottom: 8 }}><span style={{ width: `${run.total ? (run.done / run.total) * 100 : 100}%` }} /></div>
            <div className="log">{run.log.join("\n") || t("Recherche en cours…")}</div>
          </div>
        )}
      </div>
      <div className="filters">
        <div className="field"><label htmlFor="s-kind">{t("Type")}</label><select id="s-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">{t("Tous")}</option>{SIGNAL_KINDS.map((k) => <option key={k} value={k}>{t(SIGNAL_LABEL[k])}</option>)}</select></div>
        <div className="field"><label htmlFor="s-comp">{t("Concurrent")}</label><select id="s-comp" className="input" value={comp} onChange={(e) => setComp(e.target.value)}><option value="">{t("Tous")}</option>{comps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      </div>
      <div className="card flush">
        {!rows ? <div style={{ padding: 18 }}><div className="skeleton" /><div className="skeleton" /></div> : !filtered.length ? (
          <div className="empty"><strong>{t("Aucun signal.")}</strong>{t("Lancez « Rechercher de nouveaux signaux ».")}</div>
        ) : (
          <table className="table">
            <thead><tr><th>{t("Date")}</th><th>{t("Concurrent")}</th><th>{t("Type")}</th><th>{t("Titre")}</th></tr></thead>
            <tbody>{filtered.map((s) => (
              <tr key={s.id}>
                <td className="small" style={{ whiteSpace: "nowrap" }}>{fmtDate(s.published_at, lang)}</td>
                <td className="small"><strong>{s.competitor_name}</strong></td>
                <td><span className="badge grey">{t(SIGNAL_LABEL[s.kind] ?? s.kind)}</span></td>
                <td>
                  {!s.seen && <span className="badge new" style={{ marginRight: 6 }}>{t("Nouveau")}</span>}
                  <a href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => markOne(s.id)}>{s.title} <IconExternal width={12} height={12} /></a>
                  <div className="small muted">{s.source}</div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

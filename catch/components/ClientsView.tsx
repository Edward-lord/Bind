"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "./fetcher";
import { useLang, useT } from "./I18n";
import { CrmBadge, EvidenceBadge, KindBadge, PriorityBadge, PIPELINE } from "./Badges";
import { TargetDrawer } from "./TargetDrawer";
import { IconList, IconMap, IconDownload } from "./Icons";
import { REGIONS, regionOfDept } from "@/lib/regions";
import { SECTORS } from "@/lib/segments";
import { searchRegistryRaw } from "@/lib/registry";
import { bestMatch } from "@/lib/normalize";

const FranceMap = dynamic(() => import("./FranceMap"), { ssr: false, loading: () => <div className="map-wrap"><div className="skeleton" style={{ height: "100%" }} /></div> });

export type TargetLite = {
  id: string; company: string; competitors: string[]; status: string; kind: string; overlap: string | null; cat_status: string | null; cat_account: string | null; cat_owner: string | null;
  segment: string | null; segment_type: string | null; sector: string | null; priority: string; score: number; confidence: number; summary: string | null; evidence_count: number; verified_count: number;
  pipeline_status: string; assessed_at: string | null; registry: { lat?: number | null; lon?: number | null; departement?: string | null; ville?: string | null; not_found?: boolean } | null;
};

const PRIO = { haute: 3, moyenne: 2, basse: 1 } as Record<string, number>;

export function ClientsView() {
  const t = useT();
  const lang = useLang();
  const params = useSearchParams();
  const router = useRouter();
  const [rows, setRows] = useState<TargetLite[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"opportunites" | "communs" | "tous">((params.get("tab") as "communs") ?? "opportunites");
  const [view, setView] = useState<"liste" | "carte">((params.get("vue") as "carte") ?? "liste");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ region: "", status: "", competitor: "", sector: "", crm: "", pipe: "", outOfScope: false });
  const [sort, setSort] = useState<"score" | "priority" | "company" | "confidence" | "evidence">("score");
  const [selected, setSelected] = useState<string | null>(params.get("id"));
  const [geo, setGeo] = useState<{ done: number; total: number; log: string[] } | null>(null);

  const load = useCallback(() => api<{ targets: TargetLite[] }>("/api/targets").then((r) => setRows(r.targets)).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const open = (id: string | null) => {
    setSelected(id);
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("id", id); else sp.delete("id");
    router.replace(`/clients?${sp.toString()}`, { scroll: false });
  };

  const competitors = useMemo(() => [...new Set((rows ?? []).flatMap((r) => r.competitors))].sort(), [rows]);
  const base = useMemo(() => (rows ?? []).filter((r) => f.outOfScope || r.sector !== "Hors périmètre"), [rows, f.outOfScope]);
  const counts = useMemo(() => ({ opportunites: base.filter((r) => r.kind === "opportunite").length, communs: base.filter((r) => r.kind === "risque").length, tous: base.length }), [base]);
  const filtered = useMemo(() => {
    const nq = q.trim().toLowerCase();
    const list = base.filter((r) =>
      (tab === "tous" || (tab === "communs" ? r.kind === "risque" : r.kind === "opportunite")) &&
      (!nq || r.company.toLowerCase().includes(nq) || r.competitors.some((c) => c.toLowerCase().includes(nq))) &&
      (!f.region || regionOfDept(r.registry?.departement)?.id === f.region || (f.region === "none" && !regionOfDept(r.registry?.departement))) &&
      (!f.status || r.status === f.status) &&
      (!f.competitor || r.competitors.includes(f.competitor)) &&
      (!f.sector || (f.sector === "none" ? !r.sector : r.sector === f.sector)) &&
      (!f.crm || (f.crm === "absent" ? !r.cat_status : r.cat_status === f.crm)) &&
      (!f.pipe || r.pipeline_status === f.pipe),
    );
    const cmp: Record<typeof sort, (a: TargetLite, b: TargetLite) => number> = {
      score: (a, b) => b.score - a.score || (PRIO[b.priority] ?? 0) - (PRIO[a.priority] ?? 0),
      priority: (a, b) => (PRIO[b.priority] ?? 0) - (PRIO[a.priority] ?? 0) || b.score - a.score,
      company: (a, b) => a.company.localeCompare(b.company, "fr"),
      confidence: (a, b) => b.confidence - a.confidence,
      evidence: (a, b) => b.verified_count - a.verified_count || b.evidence_count - a.evidence_count,
    };
    return list.sort(cmp[sort]);
  }, [base, tab, q, f, sort]);

  /** Géocodage via le registre, interrogé directement depuis le navigateur (l'API accepte ces appels). */
  const locate = async () => {
    const todo = (rows ?? []).filter((r) => !r.registry);
    setGeo({ done: 0, total: todo.length, log: [] });
    for (let i = 0; i < todo.length; i++) {
      const r = todo[i];
      let msg = "";
      try {
        const res = await searchRegistryRaw(r.company, 5, { baseDelayMs: 1200 });
        const m = bestMatch(r.company, res, (x) => x.reg.name)?.item ?? null;
        await api(`/api/targets/${r.id}/registry`, { method: "POST", json: m ? { raw: m.raw } : { none: true } });
        msg = m ? `${r.company} → ${m.reg.name} (${m.reg.ville ?? "?"})` : `${r.company} : ${t("non trouvée au registre")}`;
      } catch {
        try { await api(`/api/targets/${r.id}/registry`, { method: "POST", json: {} }); msg = `${r.company} : ${t("localisée côté serveur")}`; }
        catch (e) { msg = `${r.company} : ${e instanceof Error ? e.message : "erreur"}`; }
      }
      setGeo((g) => g && { ...g, done: i + 1, log: [msg, ...g.log].slice(0, 50) });
      await new Promise((ok) => setTimeout(ok, 350));
    }
    load();
  };

  const regionCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of filtered) { const g = regionOfDept(r.registry?.departement); if (g) m.set(g.id, (m.get(g.id) ?? 0) + 1); }
    return m;
  }, [filtered]);
  const unlocated = (rows ?? []).filter((r) => !r.registry).length;

  return (
    <>
      <div className="row between" style={{ marginBottom: 4 }}>
        <div className="tabs" role="tablist" style={{ marginBottom: 0, borderBottom: 0 }}>
          {([["opportunites", "Pas encore chez nous"], ["communs", "Clients communs"], ["tous", "Tous"]] as const).map(([k, l]) => (
            <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}<span className="count">{counts[k]}</span></button>
          ))}
        </div>
        <div className="row">
          <a className="btn small" href="/api/export/xlsx"><IconDownload />Excel</a>
          <div className="seg" role="group" aria-label={t("Affichage")}>
            <button aria-pressed={view === "liste"} onClick={() => setView("liste")}><IconList width={14} height={14} /> {t("Liste")}</button>
            <button aria-pressed={view === "carte"} onClick={() => setView("carte")}><IconMap width={14} height={14} /> {t("Carte")}</button>
          </div>
        </div>
      </div>
      <div style={{ borderTop: "1px solid var(--line)", marginBottom: 14 }} />
      <p className="small muted" style={{ marginTop: -6 }}>
        {tab === "communs" ? t("Déjà clients de CAT et aussi clients d'un concurrent : comptes à défendre.") : tab === "opportunites" ? t("Clients d'un concurrent, absents du CRM ou simples prospects : comptes à conquérir.") : t("Toutes les entreprises identifiées dans la veille.")}
      </p>

      <div className="filters">
        <div className="field"><label htmlFor="f-q">{t("Recherche")}</label><input id="f-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Entreprise, concurrent…")} /></div>
        <div className="field"><label htmlFor="f-reg">{t("Région")}</label>
          <select id="f-reg" className="input" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}>
            <option value="">{t("Toutes")}</option>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="none">{t("Non localisées")}</option>
          </select></div>
        <div className="field"><label htmlFor="f-st">{t("Niveau de preuve")}</label>
          <select id="f-st" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">{t("Tous")}</option><option value="client_confirme">{t("Client confirmé")}</option><option value="client_probable">{t("Client probable")}</option><option value="signal_faible">{t("Signal faible")}</option>
          </select></div>
        <div className="field"><label htmlFor="f-c">{t("Concurrent")}</label>
          <select id="f-c" className="input" value={f.competitor} onChange={(e) => setF({ ...f, competitor: e.target.value })}>
            <option value="">{t("Tous")}</option>{competitors.map((c) => <option key={c}>{c}</option>)}
          </select></div>
        <div className="field"><label htmlFor="f-s">{t("Secteur")}</label>
          <select id="f-s" className="input" value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}>
            <option value="">{t("Tous")}</option>{SECTORS.filter((s) => f.outOfScope || s !== "Hors périmètre").map((s) => <option key={s} value={s}>{t(s)}</option>)}<option value="none">{t("Non évalué")}</option>
          </select></div>
        <div className="field"><label htmlFor="f-crm">{t("Statut CRM")}</label>
          <select id="f-crm" className="input" value={f.crm} onChange={(e) => setF({ ...f, crm: e.target.value })}>
            <option value="">{t("Tous")}</option><option value="client">{t("Client CAT")}</option><option value="prospect_en_cours">{t("Prospect en cours")}</option><option value="perdu">{t("Perdu")}</option><option value="a_qualifier">{t("À qualifier")}</option><option value="absent">{t("Absent du CRM")}</option>
          </select></div>
        <div className="field"><label htmlFor="f-p">{t("Suivi")}</label>
          <select id="f-p" className="input" value={f.pipe} onChange={(e) => setF({ ...f, pipe: e.target.value })}>
            <option value="">{t("Tous")}</option>{PIPELINE.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
          </select></div>
        <div className="field"><label htmlFor="f-sort">{t("Tri")}</label>
          <select id="f-sort" className="input" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="score">{t("Score d'intérêt")}</option><option value="priority">{t("Priorité")}</option><option value="confidence">{t("Confiance")}</option><option value="evidence">{t("Preuves")}</option><option value="company">{t("Nom")}</option>
          </select></div>
        <label className="check"><input type="checkbox" checked={f.outOfScope} onChange={(e) => setF({ ...f, outOfScope: e.target.checked })} />{t("Afficher les hors périmètre")}</label>
      </div>

      {err && <div className="alert error">{err}</div>}
      {!rows && !err && <div className="card">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" />)}</div>}

      {rows && view === "carte" && (
        <div className="stack">
          <div className="row between">
            <span className="small muted">{t("Points bleus : opportunités · points rouges : clients communs · taille selon la priorité.")} {unlocated > 0 && t("{n} entreprise(s) non localisée(s).", { n: unlocated })}</span>
            <button className="btn small" onClick={locate} disabled={!!geo && geo.done < geo.total}>{t("Localiser les entreprises")}</button>
          </div>
          {geo && (
            <div className="card">
              <div className="row between small"><span>{t("Localisation via le registre national")} : {geo.done} / {geo.total}</span></div>
              <div className="progress" style={{ margin: "8px 0" }}><span style={{ width: `${geo.total ? (geo.done / geo.total) * 100 : 100}%` }} /></div>
              <div className="log">{geo.log.join("\n") || t("Démarrage…")}</div>
            </div>
          )}
          <div className="chips" role="group" aria-label={t("Régions")}>
            <button className="chip" aria-pressed={!f.region} onClick={() => setF({ ...f, region: "" })}>{t("France entière")}</button>
            {REGIONS.map((r) => (
              <button key={r.id} className="chip" aria-pressed={f.region === r.id} onClick={() => setF({ ...f, region: f.region === r.id ? "" : r.id })}>
                {r.name}<span className="c">{regionCounts.get(r.id) ?? 0}</span>
              </button>
            ))}
          </div>
          <FranceMap targets={filtered} region={f.region} onSelect={open} lang={lang} />
        </div>
      )}

      {rows && view === "liste" && (
        <div className="card flush">
          {!filtered.length ? (
            <div className="empty">
              <strong>{rows.length ? t("Aucune entreprise ne correspond aux filtres.") : t("Aucune entreprise identifiée pour l'instant.")}</strong>
              {rows.length ? t("Élargissez les filtres.") : t("Importez le CRM, ajoutez les concurrents puis lancez la collecte et l'analyse.")}
              {!rows.length && <div><a className="btn primary" href="/concurrents">{t("Ajouter des concurrents")}</a></div>}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{t("Entreprise")}</th><th>{t("Concurrents")}</th><th>{t("Preuve")}</th><th>{t("Priorité")}</th><th className="num">{t("Score")}</th><th>{t("Secteur")}</th><th>{t("CRM")}</th><th>{t("Suivi")}</th></tr></thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="clickable" tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => e.key === "Enter" && open(r.id)}>
                      <td>
                        <div className="company">{r.company}</div>
                        <div className="small muted">{r.registry?.ville ?? ""}{r.verified_count ? ` · ${r.verified_count} ${t("preuve(s) vérifiée(s)")}` : ` · ${t("aucune preuve vérifiée")}`}</div>
                      </td>
                      <td className="small">{r.competitors.join(", ")}</td>
                      <td><EvidenceBadge status={r.status} /></td>
                      <td><PriorityBadge priority={r.priority} /></td>
                      <td className="num">{r.assessed_at ? r.score : "—"}</td>
                      <td className="small">{r.sector ? t(r.sector) : <span className="muted">{t("Non évalué")}</span>}</td>
                      <td>{tab === "tous" ? <KindBadge kind={r.kind} /> : <CrmBadge status={r.cat_status} approx={r.overlap === "approx"} />}</td>
                      <td className="small">{t(PIPELINE.find(([v]) => v === r.pipeline_status)?.[1] ?? r.pipeline_status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {selected && <TargetDrawer id={selected} onClose={() => open(null)} onChanged={load} />}
    </>
  );
}


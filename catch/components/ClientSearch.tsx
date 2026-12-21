"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "./fetcher";
import { useT } from "./I18n";
import type { Candidate, SearchResult } from "@/lib/client-search";

type Resp = { names: string[]; truncated: boolean; ignored: number; results: SearchResult[] };
type Pick = { id: string; name: string };

export function ClientSearch({ canExport = false }: { canExport?: boolean }) {
  const t = useT();
  const [text, setText] = useState("");
  const [resp, setResp] = useState<Resp | null>(null);
  const [picked, setPicked] = useState<Record<string, Pick>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", siren: "", website: "" });
  const [formErr, setFormErr] = useState<string | null>(null);

  const search = async () => {
    setBusy(true); setErr(null); setPicked({});
    try {
      const r = await api<Resp>("/api/clients/search", { method: "POST", json: { text } });
      setResp(r);
      const auto: Record<string, Pick> = {};
      for (const x of r.results) if (x.status === "found") auto[x.query] = { id: x.candidates[0].id, name: x.candidates[0].name };
      setPicked(auto);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const create = async (query: string) => {
    setFormErr(null);
    try {
      const r = await api<{ id: string; name: string }>("/api/clients/create", { method: "POST", json: { name: form.name, ...(form.siren.trim() ? { siren: form.siren } : {}), ...(form.website.trim() ? { website: form.website } : {}) } });
      setPicked((p) => ({ ...p, [query]: { id: r.id, name: r.name } }));
      setCreating(null);
    } catch (e) { setFormErr(e instanceof Error ? e.message : String(e)); }
  };
  const chosen = Object.entries(picked);
  const [exp, setExp] = useState<{ accounts: { url: string; rows: number }; contacts: { url: string; rows: number }; refused: number } | null>(null);
  const [expErr, setExpErr] = useState<string | null>(null);
  const [expBusy, setExpBusy] = useState(false);
  const doExport = async () => {
    setExpBusy(true); setExpErr(null); setExp(null);
    try { setExp(await api("/api/exports/prospecting", { method: "POST", json: { companyIds: [...new Set(chosen.map(([, p]) => p.id))] } })); }
    catch (e) { setExpErr(e instanceof Error ? e.message : String(e)); }
    finally { setExpBusy(false); }
  };

  const cand = (q: string, c: Candidate) => (
    <li key={c.id}>
      <label>
        <input type="radio" name={`r-${q}`} checked={picked[q]?.id === c.id} onChange={() => setPicked((p) => ({ ...p, [q]: { id: c.id, name: c.name } }))} />{" "}
        <strong>{c.name}</strong>{c.siren ? ` · SIREN ${c.siren}` : ""}{c.website ? ` · ${c.website}` : ""}{c.city ? ` · ${c.city}` : ""}
        {c.fromCrm && <> <span className="badge blue">{t("Dans le CRM")}</span></>}
        {c.match === "approx" && <> <span className="badge ocher">{t("Nom proche, à confirmer")}</span></>}
      </label>
    </li>
  );

  return (
    <div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <div className="field"><label htmlFor="cs-text">{t("Noms, SIREN ou sites (un par ligne)")}</label><textarea id="cs-text" className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <button className="btn primary" disabled={busy || text.trim().length < 2}>{busy ? t("Recherche…") : t("Rechercher")}</button>
      </form>
      {err && <div className="alert error" role="alert">{err}</div>}
      {resp && (
        <>
          {resp.truncated && <div className="alert" role="status">{t("La liste est limitée à 100 noms : les suivants n'ont pas été traités.")}</div>}
          {resp.ignored > 0 && <div className="alert" role="status">{t("{n} ligne(s) ignorée(s) (trop courtes ou trop longues).", { n: resp.ignored })}</div>}
          {resp.results.map((x) => (
            <section className="card" key={x.query} aria-label={x.query}>
              <h2>{x.query} {x.status === "found" && <span className="badge green">{t("Trouvée")}</span>}{x.status === "choose" && <span className="badge ocher">{t("À choisir")}</span>}{x.status === "none" && <span className="badge red">{t("Introuvable")}</span>}</h2>
              {x.status !== "none" && <ul style={{ listStyle: "none", padding: 0 }}>{x.candidates.map((c) => cand(x.query, c))}</ul>}
              {x.status === "choose" && <p className="muted">{t("Plusieurs entreprises correspondent : choisissez la bonne. Les autres noms continuent sans attendre.")}</p>}
              {x.status !== "found" && creating !== x.query && (
                <button type="button" className="btn" onClick={() => { setCreating(x.query); setForm({ name: x.query, siren: "", website: "" }); setFormErr(null); }}>
                  {x.status === "none" ? t("Saisir le site ou le SIREN") : t("Aucune de ces entreprises")}
                </button>
              )}
              {creating === x.query && (
                <form onSubmit={(e) => { e.preventDefault(); create(x.query); }}>
                  {formErr && <div className="alert error" role="alert">{formErr}</div>}
                  <div className="field"><label htmlFor={`n-${x.query}`}>{t("Nom")}</label><input id={`n-${x.query}`} className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div className="field"><label htmlFor={`s-${x.query}`}>SIREN</label><input id={`s-${x.query}`} className="input" inputMode="numeric" value={form.siren} onChange={(e) => setForm({ ...form, siren: e.target.value })} /></div>
                  <div className="field"><label htmlFor={`w-${x.query}`}>{t("Site web")}</label><input id={`w-${x.query}`} className="input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
                  <button className="btn primary">{t("Ajouter l'entreprise")}</button>{" "}
                  <button type="button" className="btn" onClick={() => setCreating(null)}>{t("Annuler")}</button>
                </form>
              )}
            </section>
          ))}
          <section className="card" aria-labelledby="cs-sel">
            <h2 id="cs-sel">{t("Fiches retenues")} <span className="badge grey">{chosen.length}</span></h2>
            {chosen.length === 0 && <p className="muted">{t("Aucune entreprise retenue pour l'instant.")}</p>}
            <ul>{chosen.map(([q, p]) => <li key={q}><Link href={`/entreprises/${p.id}`}>{p.name}</Link></li>)}</ul>
            {canExport && chosen.length > 0 && <button type="button" className="btn primary" disabled={expBusy} onClick={doExport}>{expBusy ? t("Préparation…") : t("Exporter les fichiers Accounts et Contacts")}</button>}
            {expErr && <div className="alert error" role="alert">{expErr}</div>}
            {exp && (
              <div className="alert" role="status">
                <p>{t("Seuls les liens validés par une personne figurent dans les fichiers ; les personnes ayant refusé la prospection en sont exclues. Les liens expirent dans 15 minutes.")}</p>
                <ul>
                  <li><a href={exp.accounts.url}>{t("Télécharger Accounts")}</a> ({exp.accounts.rows})</li>
                  <li><a href={exp.contacts.url}>{t("Télécharger Contacts")}</a> ({exp.contacts.rows})</li>
                </ul>
                {exp.refused > 0 && <p>{t("{n} entreprise(s) rattachée(s) à d'autres commerciaux n'ont pas été exportées.", { n: exp.refused })}</p>}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

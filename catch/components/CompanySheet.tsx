"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDate } from "./fetcher";
import { useT } from "./I18n";
import { safeHref } from "@/lib/safe-url";
import type { Sheet, SheetLink } from "@/lib/company-sheet";
import { STATUSES, STATUS_LABEL, type ActionStatus } from "@/lib/actions";

const PROOF: Record<SheetLink["proof"], [string, string]> = { confirmed: ["Confirmé", "green"], probable: ["Probable", "ocher"], weak: ["Faible", "grey"] };

function Src({ s, internal = false }: { s: { url?: string | null; date?: string | null } | null; internal?: boolean }) {
  const t = useT();
  if (internal) return <span className="muted">{t("Source : information interne certifiée")}</span>;
  if (!s) return <span className="muted">{t("source non renseignée")}</span>;
  const href = safeHref(s.url);
  return <span className="muted">{t("Source")} : {s.url ? (href ? <a href={href} target="_blank" rel="noopener noreferrer">{href}</a> : s.url) : "—"} · {s.date ? fmtDate(s.date) : t("date inconnue")}</span>;
}

export function CompanySheet({ id, canNote = false, canAct = false, canSearch = false, userId = null, isAdmin = false }: { id: string; canNote?: boolean; canAct?: boolean; canSearch?: boolean; userId?: string | null; isAdmin?: boolean }) {
  const t = useT();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<Sheet>(`/api/companies/${id}`).then(setSheet).catch((e) => setErr(e.message)); }, [id]);
  useEffect(() => { load(); }, [load]);
  const [body, setBody] = useState("");
  const [verified, setVerified] = useState(false);
  const [competitorId, setCompetitorId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const add = async () => {
    setBusy(true); setFormErr(null); setInfo(null);
    try {
      const r = await api<{ notLinkedReason: string | null }>(`/api/companies/${id}/notes`, { method: "POST", json: { body, verified, ...(competitorId ? { competitorId } : {}) } });
      setBody(""); setVerified(false); setCompetitorId("");
      setInfo(r.notLinkedReason ?? t("Information ajoutée."));
      load();
    } catch (e) { setFormErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const [cBusy, setCBusy] = useState(false);
  const [cInfo, setCInfo] = useState<string | null>(null);
  const [cErr, setCErr] = useState<string | null>(null);
  const findContacts = async () => {
    setCBusy(true); setCErr(null); setCInfo(null);
    try {
      const r = await api<{ added: number; skipped: { suppressed: number; duplicate: number; irrelevant: number; incomplete: number } }>(`/api/companies/${id}/contacts`, { method: "POST" });
      setCInfo(t("{n} contact(s) ajouté(s). Écartés : {s} exclu(s) de la prospection, {d} déjà connu(s), {i} hors fonctions ciblées.", { n: r.added, s: r.skipped.suppressed, d: r.skipped.duplicate, i: r.skipped.irrelevant + r.skipped.incomplete }));
      load();
    } catch (e) { setCErr(e instanceof Error ? e.message : String(e)); }
    finally { setCBusy(false); }
  };
  const [aTitle, setATitle] = useState("");
  const [aDue, setADue] = useState("");
  const [aFollow, setAFollow] = useState("");
  const [aBusy, setABusy] = useState(false);
  const [aErr, setAErr] = useState<string | null>(null);
  const addAction = async () => {
    setABusy(true); setAErr(null);
    try {
      await api(`/api/companies/${id}/actions`, { method: "POST", json: { title: aTitle, dueDate: aDue, ...(aFollow.trim() ? { followUp: aFollow } : {}) } });
      setATitle(""); setADue(""); setAFollow(""); load();
    } catch (e) { setAErr(e instanceof Error ? e.message : String(e)); }
    finally { setABusy(false); }
  };
  const setStatus = async (actionId: string, status: ActionStatus) => {
    setAErr(null);
    try { await api(`/api/actions/${actionId}`, { method: "PATCH", json: { status } }); load(); }
    catch (e) { setAErr(e instanceof Error ? e.message : String(e)); }
  };
  const toggle = async (noteId: string, v: boolean) => {
    setFormErr(null); setInfo(null);
    try { await api(`/api/notes/${noteId}/verify`, { method: "POST", json: { verified: v } }); load(); }
    catch (e) { setFormErr(e instanceof Error ? e.message : String(e)); }
  };

  if (err) return <div className="alert error" role="alert">{err}</div>;
  if (!sheet) return <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>;
  const insights = [...sheet.insights.risks, ...sheet.insights.opportunities];

  return (
    <>
      <div className="page-head"><div><h1>{sheet.name}</h1><p>{sheet.isCatClient ? t("Client CAT") : sheet.target ? t("Cible") : t("Entreprise suivie")}{sheet.excludedReason ? ` · ${t("Hors cible")} : ${sheet.excludedReason}` : ""}</p></div></div>

      <section className="card" aria-labelledby="s-id">
        <h2 id="s-id">{t("Identité")}</h2>
        <dl>
          {sheet.fields.map((f) => (
            <div key={f.key} style={{ margin: "8px 0" }}>
              <dt><strong>{t(f.label)}</strong></dt>
              <dd style={{ margin: 0 }}>
                {f.value ?? <span className="muted">{t("Non renseigné")}</span>} {f.value && <Src s={f.source} />}
                {f.crm !== null && f.gap && <div className="alert" role="status">{t("Écart avec le CRM")} : « {f.crm} ». {t("Le CRM n'est jamais modifié par CATch.")}</div>}
                {f.crm !== null && !f.gap && f.value === null && <div className="muted">{t("CRM")} : {f.crm}</div>}
              </dd>
            </div>
          ))}
        </dl>
        {sheet.sites.length > 0 && <ul>{sheet.sites.map((s) => <li key={s.id}>{t(s.type === "siege" ? "Siège" : s.type === "entrepot" ? "Entrepôt" : "Site logistique")} : {[s.address, s.postcode, s.city].filter(Boolean).join(" ") || t("adresse non renseignée")}</li>)}</ul>}
      </section>

      <section className="card" aria-labelledby="s-links">
        <h2 id="s-links">{t("Preuves : clients de concurrents")}</h2>
        {sheet.links.length === 0 && <p className="muted">{t("Aucun lien identifié pour l'instant.")}</p>}
        {sheet.links.map((l) => {
          const [pl, pt] = PROOF[l.proof];
          return (
            <article key={l.id} style={{ margin: "12px 0" }}>
              <h3>{l.competitor} <span className={`badge ${pt}`}>{t(pl)}</span> {l.usable ? <span className="badge green">{t("Validé par une personne")}</span> : <span className="badge ocher">{t("À valider avant usage commercial")}</span>}</h3>
              {l.correction && <p>{t("Correction")} : {l.correction}</p>}
              {l.evidences.map((e) => (
                <figure key={e.id} style={{ margin: "8px 0" }}>
                  <blockquote style={{ margin: 0, paddingLeft: 12, borderLeft: "3px solid var(--turquoise)" }}>« {e.quote} »</blockquote>
                  <figcaption><small>{e.verified ? <span className="badge green">{t("Citation vérifiée mot pour mot")}</span> : <span className="badge red">{t("Citation non vérifiée")}</span>} {e.contradicts && <span className="badge red">{t("Contredit le lien")}</span>}</small><br /><Src s={e.source} internal={e.internal} /></figcaption>
                </figure>
              ))}
            </article>
          );
        })}
      </section>

      <section className="card" aria-labelledby="s-ins">
        <h2 id="s-ins">{t("Risques et opportunités")}</h2>
        {insights.length === 0 && <p className="muted">{t("Aucun risque ni opportunité identifié.")}</p>}
        <ul>{insights.map((i) => <li key={i.id}><span className={`badge ${i.kind === "risque" ? "red" : "turq"}`}>{t(i.kind === "risque" ? "Risque" : "Opportunité")}</span> {i.summary} {i.hypothesis && <span className="badge grey">{t("Hypothèse")}</span>} <Src s={i.source} /></li>)}</ul>
      </section>

      <section className="card" aria-labelledby="s-ct">
        <h2 id="s-ct">{t("Décideurs")}</h2>
        {sheet.contacts.length === 0 && <p className="muted">{t("Aucun contact connu : le champ reste vide.")}</p>}
        <ul>{sheet.contacts.map((c) => <li key={c.id}><strong>{c.name}</strong>{c.title ? ` — ${c.title}` : ""}{c.email ? ` · ${c.email}` : ""}{c.phone ? ` · ${c.phone}` : ""} {c.source && <Src s={{ url: c.source.url, date: c.source.date }} />} <a href={c.linkedin} target="_blank" rel="noopener noreferrer">{t("Chercher sur LinkedIn")}</a></li>)}</ul>
        {canSearch && <p><button type="button" className="btn" disabled={cBusy} onClick={findContacts}>{cBusy ? t("Recherche…") : t("Rechercher des décideurs")}</button></p>}
        {cInfo && <div className="alert" role="status">{cInfo}</div>}
        {cErr && <div className="alert error" role="alert">{cErr}</div>}
        <p className="muted">{t("Recherche à faire à la main sur LinkedIn (aucune extraction par CATch) :")}</p>
        <ul>{sheet.searches.map((s) => <li key={s.label}><a href={s.linkedin} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
      </section>

      <section className="card" aria-labelledby="s-notes">
        <h2 id="s-notes">{t("Informations internes")}</h2>
        {sheet.notes.length === 0 && <p className="muted">{t("Aucune note pour l'instant.")}</p>}
        <p className="muted">{t("Une information certifiée par une personne prime sur les sources publiques.")}</p>
        <ul>{sheet.notes.map((n) => (
          <li key={n.id}>{n.body} {n.verified ? <span className="badge green">{t("Certifiée")}</span> : <span className="badge grey">{t("Non certifiée")}</span>} <span className="muted">{n.author ?? "—"} · {fmtDate(n.created_at)}</span>
            {canNote && (isAdmin || n.authorId === userId) && <> <button type="button" className="btn small" onClick={() => toggle(n.id, !n.verified)}>{n.verified ? t("Retirer la certification") : t("Certifier")}</button></>}
          </li>
        ))}</ul>
        {info && <div className="alert" role="status">{info}</div>}
        {formErr && <div className="alert error" role="alert">{formErr}</div>}
        {canNote && (
          <form onSubmit={(e) => { e.preventDefault(); add(); }}>
            <div className="field"><label htmlFor="n-body">{t("Ajouter une information interne")}</label><textarea id="n-body" className="input" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /></div>
            <div className="field"><label htmlFor="n-comp">{t("Concerne le client d'un concurrent (facultatif)")}</label>
              <select id="n-comp" className="input" value={competitorId} onChange={(e) => { setCompetitorId(e.target.value); if (e.target.value) setVerified(true); }}>
                <option value="">{t("Aucun")}</option>
                {sheet.competitors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
            <div className="field"><label><input type="checkbox" checked={verified} disabled={!!competitorId} onChange={(e) => setVerified(e.target.checked)} /> {t("Je certifie cette information")}</label></div>
            <button className="btn primary" disabled={busy || body.trim().length < 3}>{busy ? t("Ajout…") : t("Ajouter")}</button>
          </form>
        )}
      </section>

      <section className="card" aria-labelledby="s-act">
        <h2 id="s-act">{t("Actions")}</h2>
        {sheet.actions.length === 0 && <p className="muted">{t("Aucune action pour l'instant.")}</p>}
        <ul>{sheet.actions.map((a) => (
          <li key={a.id}>{a.title} — {a.owner ?? "—"} · {fmtDate(a.due_date)} {a.overdue && <span className="badge red">{t("En retard")}</span>}{a.follow_up ? ` — ${a.follow_up}` : ""}
            {canAct && (isAdmin || a.ownerId === userId) ? (
              <> <label className="sr-only" htmlFor={`as-${a.id}`}>{t("Statut")}</label>
              <select id={`as-${a.id}`} className="input" value={a.status} onChange={(e) => setStatus(a.id, e.target.value as ActionStatus)}>{STATUSES.map((s2) => <option key={s2} value={s2}>{t(STATUS_LABEL[s2])}</option>)}</select></>
            ) : <> <span className="badge grey">{t(STATUS_LABEL[a.status as ActionStatus] ?? a.status)}</span></>}
          </li>
        ))}</ul>
        {aErr && <div className="alert error" role="alert">{aErr}</div>}
        {canAct && (
          <form onSubmit={(e) => { e.preventDefault(); addAction(); }}>
            <div className="field"><label htmlFor="a-title">{t("Nouvelle action")}</label><input id="a-title" className="input" maxLength={200} value={aTitle} onChange={(e) => setATitle(e.target.value)} /></div>
            <div className="field"><label htmlFor="a-due">{t("Échéance")}</label><input id="a-due" className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={aDue} onChange={(e) => setADue(e.target.value)} /></div>
            <div className="field"><label htmlFor="a-follow">{t("Suivi (facultatif)")}</label><input id="a-follow" className="input" maxLength={1000} value={aFollow} onChange={(e) => setAFollow(e.target.value)} /></div>
            <p className="muted">{t("Vous serez le responsable de cette action.")}</p>
            <button className="btn primary" disabled={aBusy || aTitle.trim().length < 3 || !aDue}>{aBusy ? t("Ajout…") : t("Créer l'action")}</button>
          </form>
        )}
      </section>
    </>
  );
}

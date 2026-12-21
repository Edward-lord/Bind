"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "./fetcher";
import { useT } from "./I18n";
import { safeHref } from "@/lib/safe-url";
import type { Sheet, SheetLink } from "@/lib/company-sheet";

const PROOF: Record<SheetLink["proof"], [string, string]> = { confirmed: ["Confirmé", "green"], probable: ["Probable", "ocher"], weak: ["Faible", "grey"] };

function Src({ s }: { s: { url?: string | null; date?: string | null } | null }) {
  const t = useT();
  if (!s) return <span className="muted">{t("source non renseignée")}</span>;
  const href = safeHref(s.url);
  return <span className="muted">{t("Source")} : {s.url ? (href ? <a href={href} target="_blank" rel="noopener noreferrer">{href}</a> : s.url) : "—"} · {s.date ? fmtDate(s.date) : t("date inconnue")}</span>;
}

export function CompanySheet({ id }: { id: string }) {
  const t = useT();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Sheet>(`/api/companies/${id}`).then(setSheet).catch((e) => setErr(e.message)); }, [id]);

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
                  <figcaption><small>{e.verified ? <span className="badge green">{t("Citation vérifiée mot pour mot")}</span> : <span className="badge red">{t("Citation non vérifiée")}</span>} {e.contradicts && <span className="badge red">{t("Contredit le lien")}</span>}</small><br /><Src s={e.source} /></figcaption>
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
        <ul>{sheet.contacts.map((c) => <li key={c.id}><strong>{c.name}</strong>{c.title ? ` — ${c.title}` : ""}{c.email ? ` · ${c.email}` : ""}{c.phone ? ` · ${c.phone}` : ""} {c.source && <Src s={{ url: c.source.url, date: c.source.date }} />}</li>)}</ul>
        <p className="muted">{t("Recherche à faire à la main sur LinkedIn (aucune extraction par CATch) :")}</p>
        <ul>{sheet.searches.map((s) => <li key={s.label}><a href={s.linkedin} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
      </section>

      <section className="card" aria-labelledby="s-notes">
        <h2 id="s-notes">{t("Informations internes")}</h2>
        {sheet.notes.length === 0 && <p className="muted">{t("Aucune note pour l'instant.")}</p>}
        <ul>{sheet.notes.map((n) => <li key={n.id}>{n.body} {n.verified && <span className="badge green">{t("Vérifiée")}</span>} <span className="muted">{n.author ?? "—"} · {fmtDate(n.created_at)}</span></li>)}</ul>
      </section>

      <section className="card" aria-labelledby="s-act">
        <h2 id="s-act">{t("Actions")}</h2>
        {sheet.actions.length === 0 && <p className="muted">{t("Aucune action pour l'instant.")}</p>}
        <ul>{sheet.actions.map((a) => <li key={a.id}>{a.title} — {a.owner ?? "—"} · {fmtDate(a.due_date)} {a.overdue && <span className="badge red">{t("En retard")}</span>}{a.follow_up ? ` — ${a.follow_up}` : ""}</li>)}</ul>
      </section>
    </>
  );
}

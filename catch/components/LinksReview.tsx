"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDate, fmtDateTime } from "./fetcher";
import { useT } from "./I18n";
import { safeHref } from "@/lib/safe-url";
import type { LinkItem } from "@/lib/links-query";

type Review = LinkItem["review"];
type Data = { links: LinkItem[]; counts: Record<Review, number> };
const TABS: { key: Review; label: string }[] = [{ key: "pending", label: "À valider" }, { key: "approved", label: "Validés" }, { key: "rejected", label: "Écartés" }];
const PROOF: Record<LinkItem["proof"], [string, string]> = { confirmed: ["Confirmé", "green"], probable: ["Probable", "ocher"], weak: ["Faible", "grey"] };
const DOC_TYPE: Record<string, string> = { site_officiel: "Site officiel", presse: "Presse", appel_offres: "Appel d'offres", registre: "Registre", rapport: "Rapport", autre: "Autre source" };

type Dialog = { link: LinkItem; kind: "correct" | "reject" } | null;

export function LinksReview() {
  const t = useT();
  const [tab, setTab] = useState<Review>("pending");
  const [data, setData] = useState<Data | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback((review: Review) => {
    setData(null);
    api<Data>(`/api/links?review=${review}`).then((d) => { setData(d); setLoadErr(null); }).catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(tab); }, [tab, load]);

  const decide = async (link: LinkItem, body: Record<string, unknown>, okMsg: string) => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/links/${link.id}/review`, { method: "POST", json: { ...body, expected: link.review } });
      setDialog(null); setText(""); setDone(okMsg); load(tab);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="seg" role="group" aria-label={t("Filtrer les liens")}>
        {TABS.map((x) => (
          <button key={x.key} type="button" aria-pressed={tab === x.key} onClick={() => { setTab(x.key); setDone(null); setErr(null); }}>
            {t(x.label)}{data ? ` (${data.counts[x.key]})` : ""}
          </button>
        ))}
      </div>
      {done && <div className="alert" role="status">{done}</div>}
      {err && !dialog && <div className="alert error" role="alert">{err}</div>}
      {loadErr && <div className="alert error" role="alert">{loadErr} <button className="btn small" onClick={() => load(tab)}>{t("Réessayer")}</button></div>}
      {!data && !loadErr && <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>}
      {data && data.links.length === 0 && (
        <div className="card">
          <p>{tab === "pending" ? t("Aucun lien à valider pour l'instant.") : tab === "approved" ? t("Aucun lien validé pour l'instant.") : t("Aucun lien écarté.")}</p>
          {tab === "pending" && <Link className="btn" href="/collecte">{t("Lancer une recherche")}</Link>}
        </div>
      )}
      {data?.links.map((l) => {
        const [pl, pt] = PROOF[l.proof];
        return (
          <article className="card" key={l.id} aria-labelledby={`l-${l.id}`}>
            <h2 id={`l-${l.id}`}><Link href={`/entreprises/${l.company.id}`}>{l.company.name}</Link> <span aria-hidden="true">→</span><span className="sr-only">{t("client de")}</span> {l.competitor.name} <span className={`badge ${pt}`}>{t(pl)}</span></h2>
            <p className="muted">{t("Le statut de preuve est calculé par CATch à partir des citations vérifiées ; il ne remplace pas votre validation.")}</p>
            {l.evidences.map((e) => {
              const href = safeHref(e.source?.url);
              return (
                <figure key={e.id} style={{ margin: "12px 0" }}>
                  <blockquote style={{ margin: 0, paddingLeft: 12, borderLeft: "3px solid var(--turquoise)" }}>« {e.quote} »</blockquote>
                  <figcaption>
                    <small>
                      {e.quote_verified ? <span className="badge green">{t("Citation vérifiée mot pour mot")}</span> : <span className="badge red">{t("Citation non vérifiée")}</span>}{" "}
                      <span className="badge grey">{e.strength === "explicit" ? t("Source explicite") : t("Indice indirect")}</span>{" "}
                      {e.polarity === "contradicts" && <span className="badge red">{t("Contredit le lien")}</span>}
                    </small>
                    <p><strong>{t("Raisonnement")}</strong> : {e.reasoning}</p>
                    <p className="muted">
                      {t("Source")} : {e.source ? (href ? <a href={href} target="_blank" rel="noopener noreferrer">{href}</a> : e.source.url) : t("note interne")}
                      {e.source && <> · {t(DOC_TYPE[e.source.doc_type] ?? "Autre source")} · {e.source.published_at ? fmtDate(e.source.published_at) : t("date de publication inconnue")}</>}
                    </p>
                  </figcaption>
                </figure>
              );
            })}
            {l.review !== "pending" && (
              <p className="muted">
                {l.review === "approved" ? t("Validé") : t("Écarté")} {l.reviewer ? t("par {n}", { n: l.reviewer }) : ""} {l.reviewed_at ? t("le {d}", { d: fmtDateTime(l.reviewed_at) }) : ""}
                {l.correction ? ` — ${l.correction}` : ""}
              </p>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {l.review !== "approved" && <button className="btn primary" disabled={busy} onClick={() => decide(l, { action: "approve" }, t("Lien validé."))}>{t("Valider")}</button>}
              <button className="btn" disabled={busy} onClick={() => { setDialog({ link: l, kind: "correct" }); setText(l.correction ?? ""); setErr(null); }}>{t("Corriger")}</button>
              {l.review !== "rejected" && <button className="btn danger" disabled={busy} onClick={() => { setDialog({ link: l, kind: "reject" }); setText(""); setErr(null); }}>{t("Écarter")}</button>}
            </div>
          </article>
        );
      })}

      {dialog?.kind === "correct" && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="corr-title">
            <h2 id="corr-title">{t("Corriger puis valider")}</h2>
            <p className="muted">{dialog.link.company.name} → {dialog.link.competitor.name}</p>
            {err && <div className="alert error" role="alert">{err}</div>}
            <div className="field">
              <label htmlFor="corr-text">{t("Correction (visible avec le lien)")}</label>
              <textarea id="corr-text" className="input" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setDialog(null)} disabled={busy}>{t("Annuler")}</button>
              <button className="btn primary" disabled={busy || text.trim().length < 3} onClick={() => decide(dialog.link, { action: "correct", correction: text }, t("Lien corrigé et validé."))}>{t("Corriger et valider")}</button>
            </div>
          </div>
        </div>
      )}
      {dialog?.kind === "reject" && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="rej-title" aria-describedby="rej-desc">
            <h2 id="rej-title">{t("Écarter ce lien ?")}</h2>
            <p id="rej-desc">{t("« {a} → {b} » sera écarté et ne sera plus proposé par les prochaines recherches. Votre nom et la date sont enregistrés.", { a: dialog.link.company.name, b: dialog.link.competitor.name })}</p>
            {err && <div className="alert error" role="alert">{err}</div>}
            <div className="field">
              <label htmlFor="rej-text">{t("Motif (facultatif)")}</label>
              <textarea id="rej-text" className="input" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setDialog(null)} disabled={busy} autoFocus>{t("Conserver")}</button>
              <button className="btn danger" disabled={busy} onClick={() => decide(dialog.link, { action: "reject", confirm: true, reason: text }, t("Lien écarté."))}>{t("Écarter définitivement")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

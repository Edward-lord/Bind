"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, copyText, fmtDate } from "./fetcher";
import { useLang, useT } from "./I18n";
import { CrmBadge, EvidenceBadge, PriorityBadge } from "./Badges";
import { JobPanel } from "./JobPanel";
import { IconCopy, IconDownload, IconExternal, IconSearch } from "./Icons";
import { searchRegistryRaw, type Registry } from "@/lib/registry";
import { bestMatch } from "@/lib/normalize";
import type { ProspectPlan } from "@/lib/schemas";

type Profile = {
  name: string;
  crm: { account: string; status: string; owner: string | null; kind: string } | null;
  target: { id: string; company: string; status: string; priority: string; score: number; summary: string | null } | null;
  evidence: unknown[];
  competitors: { name: string; level: "verifiee" | "non_verifiee" | "cite_presse"; quote: string | null; url: string; source: string; date: string | null }[];
  news: { title: string; url: string; source: string; published_at: string | null; competitors: string[] }[];
  newsError: string | null;
  notes: { content: string; created_at: string }[];
  contacts: { name: string; title: string | null; department: string | null; email: string | null; mobile: string | null }[];
  segments: { segment: string; segmentEn: string; type: string; name: string; kind: string }[];
  roles: { label: string; linkedin: string; salesNav: string; fromAnalysis: boolean }[];
};
type Suggestion = { label: string; origin: "veille" | "registre"; sub?: string; siren?: string };
const RECENT_KEY = "catch_recent_searches";

export function CompanyProfile() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const siren = params.get("siren") ?? "";
  const [input, setInput] = useState(q);
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [sel, setSel] = useState(-1);
  const [showSugs, setShowSugs] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [registry, setRegistry] = useState<{ raw: unknown; reg: Registry } | null>(null);
  const [regErr, setRegErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [priority, setPriority] = useState<{ id: string; company: string; competitors: string[]; score: number; status: string; priority: string }[]>([]);
  const [planJob, setPlanJob] = useState<string | null>(null);
  const [plan, setPlan] = useState<ProspectPlan | null>(null);
  const [facts, setFacts] = useState<{ n: number; fait: string; source: string }[]>([]);
  const [note, setNote] = useState("");
  const [noteOk, setNoteOk] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setInput(q); }, [q]);
  useEffect(() => {
    try { setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]")); } catch { setRecent([]); }
    api<{ targets: { id: string; company: string; competitors: string[]; score: number; status: string; priority: string; kind: string; cat_status: string | null; sector: string | null }[] }>("/api/targets")
      .then((r) => setPriority(r.targets.filter((x) => x.kind === "opportunite" && x.cat_status !== "client" && x.sector !== "Hors périmètre").sort((a, b) => b.score - a.score).slice(0, 8)))
      .catch(() => {});
  }, []);

  // Suggestions pendant la saisie : veille (serveur) puis registre (interrogé depuis le navigateur).
  useEffect(() => {
    const v = input.trim();
    if (v.length < 2 || v === q) { setSugs([]); return; }
    const id = setTimeout(async () => {
      const [veille, reg] = await Promise.all([
        api<{ targets: { company: string; sector: string | null }[] }>(`/api/search?q=${encodeURIComponent(v)}`).then((r) => r.targets).catch(() => []),
        searchRegistryRaw(v, 6, { tries: 1 }).catch(() => []),
      ]);
      setSugs([
        ...veille.map((x) => ({ label: x.company, origin: "veille" as const, sub: x.sector ?? undefined })),
        ...reg.map((x) => ({ label: x.reg.name, origin: "registre" as const, sub: [x.reg.ville, x.reg.siren].filter(Boolean).join(" · "), siren: x.reg.siren })),
      ]);
      setSel(-1);
    }, 220);
    return () => clearTimeout(id);
  }, [input, q]);

  const go = (name: string, s?: string) => {
    if (!name.trim()) return;
    setShowSugs(false);
    router.push(`/recherche?q=${encodeURIComponent(name.trim())}${s ? `&siren=${s}` : ""}`);
  };

  const load = useCallback(async () => {
    if (!q) { setProfile(null); return; }
    setLoading(true); setErr(null); setPlan(null); setPlanJob(null); setRegistry(null); setRegErr(null); setFacts([]);
    const next = [q, ...recent.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
    api<Profile>(`/api/profile?q=${encodeURIComponent(q)}`).then(setProfile).catch((e) => setErr(e.message)).finally(() => setLoading(false));
    try {
      const res = await searchRegistryRaw(siren || q, 5);
      const m = siren ? res.find((x) => x.reg.siren === siren) : bestMatch(q, res, (x) => x.reg.name)?.item;
      setRegistry(m ?? null);
      if (!m) setRegErr(t("Aucune correspondance sûre dans le registre national."));
    } catch (e) {
      setRegErr(e instanceof Error ? t(e.message) : String(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, siren]);
  useEffect(() => { load(); }, [load]);

  const preparePlan = async () => {
    const r = await api<{ job_id: string; facts: typeof facts }>("/api/profile/plan", { method: "POST", json: { q, registry: registry?.raw ?? null } });
    setFacts(r.facts);
    setPlanJob(r.job_id);
  };
  const saveNote = async () => {
    await api("/api/notes", { method: "POST", json: { scope: "entreprise", subject: profile?.target?.company ?? q, content: note } });
    setNote(""); setNoteOk(true);
    api<Profile>(`/api/profile?q=${encodeURIComponent(q)}`).then(setProfile).catch(() => {});
  };

  const reg = registry?.reg;
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <form onSubmit={(e) => { e.preventDefault(); if (sel >= 0 && sugs[sel]) go(sugs[sel].label, sugs[sel].siren); else go(input); }} role="search">
          <label htmlFor="company-q">{t("Entreprise")}</label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <div className="suggest" style={{ flex: 1 }} ref={boxRef}>
              <input
                id="company-q" className="input" value={input} autoComplete="off" placeholder={t("Ex. Stellantis, Kawasaki France, Lamberet…")}
                role="combobox" aria-expanded={showSugs && sugs.length > 0} aria-controls="sugs" aria-autocomplete="list"
                onChange={(e) => { setInput(e.target.value); setShowSugs(true); }}
                onFocus={() => setShowSugs(true)}
                onBlur={() => setTimeout(() => setShowSugs(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(sugs.length - 1, s + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(-1, s - 1)); }
                  if (e.key === "Escape") setShowSugs(false);
                }}
              />
              {showSugs && sugs.length > 0 && (
                <ul id="sugs" role="listbox">
                  {sugs.map((s, i) => (
                    <li key={s.origin + s.label + i}>
                      <button type="button" role="option" aria-selected={i === sel} onMouseDown={(e) => e.preventDefault()} onClick={() => go(s.label, s.siren)}>
                        <span><strong>{s.label}</strong>{s.sub && <span className="small muted"> · {s.sub}</span>}</span>
                        <span className={`badge ${s.origin === "veille" ? "turq" : "grey"}`}>{s.origin === "veille" ? t("Dans la veille") : t("Registre")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button className="btn primary" type="submit"><IconSearch />{t("Rechercher")}</button>
          </div>
        </form>
      </div>

      {!q && (
        <div className="cols-2">
          <div className="card">
            <h2>{t("Dernières recherches")}</h2>
            {recent.length ? <ul className="list">{recent.map((r) => <li key={r}><a href={`/recherche?q=${encodeURIComponent(r)}`}>{r}</a></li>)}</ul> : <p className="muted">{t("Aucune recherche récente sur ce navigateur.")}</p>}
          </div>
          <div className="card">
            <h2>{t("À prospecter en priorité")}</h2>
            {priority.length ? (
              <ul className="list">{priority.map((p) => (
                <li key={p.id} className="list-item">
                  <div><a className="company" href={`/recherche?q=${encodeURIComponent(p.company)}`}>{p.company}</a><div className="small muted">{t("Chez")} {p.competitors.join(", ")}</div></div>
                  <div className="row" style={{ gap: 6 }}><EvidenceBadge status={p.status} /><span className="mono small">{p.score}</span></div>
                </li>
              ))}</ul>
            ) : <p className="muted">{t("Les meilleures opportunités apparaîtront ici après l'analyse.")}</p>}
          </div>
        </div>
      )}

      {q && err && <div className="alert error">{err}</div>}
      {q && loading && !profile && <div className="card">{[1, 2, 3].map((i) => <div key={i} className="skeleton" />)}</div>}

      {q && profile && (
        <div className="grid-main">
          <div>
            <div className="card">
              <div className="card-head">
                <h2 style={{ fontSize: 20, color: "var(--ink)" }}>{reg?.name ?? profile.name}</h2>
                <div className="row" style={{ gap: 6 }}>
                  <CrmBadge status={profile.crm?.status ?? null} approx={profile.crm?.kind === "approx"} />
                  {profile.segments[0] && <span className={`badge ${profile.segments[0].type === "actuel" ? "turq" : "red"}`}>{profile.segments[0].type === "actuel" ? t("Compte actuel CAT") : t("Compte cible CAT")} · {lang === "en" ? profile.segments[0].segmentEn : t(profile.segments[0].segment)}</span>}
                </div>
              </div>
              {regErr && <div className="alert warn small">{regErr}</div>}
              <dl className="kv">
                <dt>SIREN</dt><dd>{reg?.siren ?? "—"}</dd>
                <dt>{t("Siège")}</dt><dd>{reg ? `${reg.siege ?? ""} ${reg.code_postal ?? ""} ${reg.ville ?? ""}`.trim() : "—"}</dd>
                <dt>{t("Effectif")}</dt><dd>{reg?.effectif ?? "—"}</dd>
                <dt>{t("Catégorie")}</dt><dd>{reg?.categorie ?? "—"}</dd>
                <dt>NAF</dt><dd>{reg ? `${reg.naf ?? "—"}${reg.naf_label ? ` — ${reg.naf_label}` : ""}` : "—"}</dd>
                <dt>{t("Établissements")}</dt><dd>{reg ? `${reg.etablissements_ouverts ?? "?"} ${t("ouverts")} / ${reg.etablissements ?? "?"}` : "—"}</dd>
                <dt>{t("Statut CRM")}</dt><dd>{profile.crm ? `${profile.crm.account}${profile.crm.kind === "approx" ? ` (${t("rapprochement approximatif")})` : ""}` : t("Absent du CRM")}</dd>
                <dt>{t("Commercial")}</dt><dd>{profile.crm?.owner ?? "—"}</dd>
                <dt>{t("Veille")}</dt>
                <dd>{profile.target ? <span className="row" style={{ gap: 6 }}><EvidenceBadge status={profile.target.status} /><PriorityBadge priority={profile.target.priority} /><Link href={`/clients?id=${profile.target.id}`}>{t("Voir l'analyse complète")}</Link></span> : <span className="muted">{t("Pas encore identifiée dans la veille")}</span>}</dd>
              </dl>
              {profile.notes.length > 0 && (
                <>
                  <h3 style={{ marginTop: 14 }}>{t("Notes internes")}</h3>
                  {profile.notes.map((n, i) => <p key={i} className="small"><span className="muted">{fmtDate(n.created_at, lang)} — </span>{n.content}</p>)}
                </>
              )}
            </div>

            <div className="card">
              <h2>{t("Décideurs à contacter")}</h2>
              <p className="small muted">{t("Trois fonctions prioritaires, puis les rôles proposés par l'analyse. Liens de recherche uniquement : rien n'est aspiré.")}</p>
              <table className="table"><tbody>
                {profile.roles.map((r, i) => (
                  <tr key={r.label}>
                    <td>{i < 3 && <span className="badge blue" style={{ marginRight: 6 }}>{t("Prioritaire")}</span>}{t(r.label)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <a href={r.salesNav} target="_blank" rel="noopener noreferrer">Sales Navigator</a>{" · "}
                      <a href={r.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
                    </td>
                  </tr>
                ))}
              </tbody></table>
              {reg?.dirigeants?.length ? (<><h3 style={{ marginTop: 14 }}>{t("Dirigeants (registre)")}</h3><ul className="small">{reg.dirigeants.map((d) => <li key={d.nom}>{d.nom}{d.qualite ? ` — ${d.qualite}` : ""}</li>)}</ul></>) : null}
              {profile.contacts.length > 0 && (<><h3 style={{ marginTop: 14 }}>{t("Contacts déjà dans le CRM")}</h3><ul className="small">{profile.contacts.map((c) => <li key={c.name}>{c.name}{c.title ? ` — ${c.title}` : ""}{c.email ? ` · ${c.email}` : ""}{c.mobile ? ` · ${c.mobile}` : ""}</li>)}</ul></>)}
            </div>

            <div className="card">
              <h2>{t("Concurrents avec qui l'entreprise travaille")}</h2>
              {!profile.competitors.length ? <p className="muted">{t("Aucun concurrent suivi n'est associé à cette entreprise.")}</p> : (
                <ul className="list">{profile.competitors.map((c) => (
                  <li key={c.name}>
                    <div className="row" style={{ gap: 8 }}>
                      <strong>{c.name}</strong>
                      <span className={`badge ${c.level === "verifiee" ? "green" : c.level === "non_verifiee" ? "ocher" : "grey"}`}>{c.level === "verifiee" ? t("Preuve vérifiée") : c.level === "non_verifiee" ? t("Preuve non vérifiée") : t("Simplement cité dans la presse")}</span>
                      {c.url && <a className="small" href={c.url} target="_blank" rel="noopener noreferrer">{c.source || t("source")} <IconExternal width={12} height={12} /></a>}
                    </div>
                    {c.quote && <blockquote className={`quote ${c.level === "verifiee" ? "ok" : ""}`}>« {c.quote} »</blockquote>}
                    {c.level === "cite_presse" && <p className="small muted">{t("Une mention commune dans un article n'est pas une preuve de contrat.")}</p>}
                  </li>
                ))}</ul>
              )}
            </div>

            <div className="card">
              <h2>{t("Actualités récentes")}</h2>
              {profile.newsError && <div className="alert warn small">{t(profile.newsError)}</div>}
              {!profile.news.length && !profile.newsError && <p className="muted">{t("Aucune actualité récente qui nomme l'entreprise (Google Actualités, France).")}</p>}
              <ul className="list">{profile.news.map((n) => (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                  <div className="small muted">{n.source} · {fmtDate(n.published_at, lang)}{n.competitors.length ? ` · ${t("concurrents cités")} : ${n.competitors.join(", ")}` : ""}</div>
                </li>
              ))}</ul>
            </div>
          </div>

          <aside>
            <div className="card">
              <h2>{t("Plan de prospection")}</h2>
              {!planJob && !plan && (
                <>
                  <p className="small muted">{t("Angle, services CAT, accroches sourcées, messages LinkedIn et e-mails par fonction, questions de découverte et objections.")}</p>
                  <button className="btn primary" onClick={preparePlan} style={{ width: "100%" }}>{t("Préparer la prospection")}</button>
                </>
              )}
              {planJob && !plan && <JobPanel jobId={planJob} compact label={t("Plan de prospection en attente de Claude")} onDone={(j) => setPlan(j.result as ProspectPlan)} />}
              {plan && <PlanView plan={plan} facts={facts} />}
              <a className="btn small" style={{ marginTop: 12, width: "100%" }} href={`/api/export/pptx?type=fiche&q=${encodeURIComponent(q)}${plan && planJob ? `&plan=${planJob}` : ""}`}><IconDownload />{t("Exporter la fiche (PowerPoint)")}</a>
            </div>
            <div className="card">
              <h2>{t("Noter une information")}</h2>
              <label htmlFor="note-info" className="sr-only">{t("Note")}</label>
              <textarea id="note-info" className="input" rows={3} value={note} placeholder={t("Contact, rendez-vous, contexte…")} onChange={(e) => { setNote(e.target.value); setNoteOk(false); }} />
              <button className="btn small" style={{ marginTop: 8 }} disabled={!note.trim()} onClick={saveNote}>{t("Enregistrer la note")}</button>
              {noteOk && <p className="small" style={{ color: "var(--green-text)", marginTop: 6 }}>{t("Note enregistrée : prise en compte à la prochaine analyse.")}</p>}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function CopyBtn({ text }: { text: string }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return <button className="btn ghost small" onClick={async () => setOk(await copyText(text))} aria-label={t("Copier")}><IconCopy />{ok ? t("Copié") : t("Copier")}</button>;
}

function PlanView({ plan, facts }: { plan: ProspectPlan; facts: { n: number; fait: string; source: string }[] }) {
  const t = useT();
  return (
    <div className="stack small">
      <div><h3>{t("Angle d'approche")}</h3><p>{plan.angle}</p></div>
      {plan.services.length > 0 && <div><h3>{t("Services CAT à proposer")}</h3><div className="chips">{plan.services.map((s) => <span key={s} className="badge blue">{t(s)}</span>)}</div></div>}
      {plan.hooks.length > 0 && <div><h3>{t("Accroches")}</h3><ul>{plan.hooks.map((h, i) => <li key={i}>{h.text} <span className="muted">[{t("fait")} {h.fact}]</span></li>)}</ul></div>}
      {plan.messages.map((m, i) => (
        <div key={i} style={{ borderTop: "1px solid var(--line-2)", paddingTop: 8 }}>
          <h3>{t(m.role)}</h3>
          <div className="copy-row"><div className="txt"><strong>LinkedIn</strong> <span className="muted">({m.linkedin.length}/300)</span><p>{m.linkedin}</p></div><CopyBtn text={m.linkedin} /></div>
          <div className="copy-row"><div className="txt"><strong>{t("E-mail")}</strong> <span className="muted">({m.email.split(/\s+/).filter(Boolean).length}/90 {t("mots")})</span><p><em>{m.email_subject}</em></p><p style={{ whiteSpace: "pre-wrap" }}>{m.email}</p></div><CopyBtn text={`${m.email_subject}\n\n${m.email}`} /></div>
        </div>
      ))}
      {plan.discovery_questions.length > 0 && <div><h3>{t("Questions de découverte")}</h3><ul>{plan.discovery_questions.map((q) => <li key={q}>{q}</li>)}</ul></div>}
      {plan.objections.length > 0 && <div><h3>{t("Objections probables")}</h3>{plan.objections.map((o, i) => <p key={i}><strong>{o.objection}</strong><br />{o.response}</p>)}</div>}
      {facts.length > 0 && (
        <details>
          <summary>{t("Faits utilisés pour rédiger")} ({facts.length})</summary>
          <ol style={{ paddingLeft: 18 }}>{facts.map((f) => <li key={f.n}>{f.fait} <span className="muted">— {f.source}</span></li>)}</ol>
        </details>
      )}
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./fetcher";
import { useT } from "./I18n";
import { safeHref } from "@/lib/safe-url";
import type { SampleView, SampleItem } from "@/lib/precision-store";
import type { Summary, Verdict } from "@/lib/precision";

const STATUS: Record<Summary["status"], [string, string, string]> = {
  insufficient: ["Échantillon insuffisant", "grey", "Il faut au moins 30 jugements tranchés (correct ou incorrect) avant de conclure."],
  reached: ["Critère atteint", "green", "La borne basse de l'intervalle à 95 % est au moins à 90 %."],
  not_reached: ["Critère non atteint", "red", "Même la borne haute de l'intervalle à 95 % reste sous 90 %."],
  inconclusive: ["Inconclusif", "ocher", "Le taux observé est trop proche de 90 % pour conclure : jugez un échantillon plus grand."],
};
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(1)} %`);

export function PrecisionView({ canCreate, canJudge }: { canCreate: boolean; canJudge: boolean }) {
  const t = useT();
  const [data, setData] = useState<{ samples: SampleView[]; overall: Summary } | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [size, setSize] = useState(40);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ samples: SampleView[]; overall: Summary }>("/api/precision/samples").then((d) => { setData(d); setLoadErr(null); }).catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setBusy(true); setErr(null);
    try { const s = await api<{ id: string }>("/api/precision/samples", { method: "POST", json: { size } }); load(); setOpen(s.id); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const o = data?.overall;
  const [label, tone, hint] = o ? STATUS[o.status] : ["", "grey", ""];
  return (
    <div>
      {loadErr && <div className="alert error" role="alert">{loadErr}</div>}
      {!data && !loadErr && <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>}
      {o && (
        <div className="card" role="status">
          <h2>{t("Critère : 90 % des liens confirmés sont justes")} <span className={`badge ${tone}`}>{t(label)}</span></h2>
          <p>{o.rate === null ? t("Aucun jugement tranché pour l'instant.") : t("Taux observé : {r} sur {n} liens tranchés (intervalle à 95 % : {l} à {h}).", { r: pct(o.rate), n: o.correct + o.incorrect, l: pct(o.low), h: pct(o.high) })}</p>
          <p className="muted">{t(hint)}</p>
          <ul className="checklist" style={{ listStyle: "none", padding: 0 }}>
            <li>{t("Corrects")} : <strong>{o.correct}</strong> · {t("Incorrects")} : <strong>{o.incorrect}</strong> · {t("Douteux (exclus du taux)")} : <strong>{o.unclear}</strong> · {t("À juger")} : <strong>{o.pending}</strong></li>
          </ul>
        </div>
      )}
      {canCreate && (
        <div className="card">
          <h2>{t("Tirer un nouvel échantillon")}</h2>
          <p className="muted">{t("Tirage au hasard parmi les liens « confirmés » jamais échantillonnés. Un lien ne peut pas être jugé par la personne qui l'a validé ou écarté.")}</p>
          {err && <div className="alert error" role="alert">{err}</div>}
          <div className="field"><label htmlFor="p-size">{t("Nombre de liens")}</label><input id="p-size" className="input" type="number" min={1} max={500} value={size} onChange={(e) => setSize(Number(e.target.value))} /></div>
          <button className="btn primary" disabled={busy || !(size >= 1)} onClick={create}>{busy ? t("Tirage…") : t("Tirer l'échantillon")}</button>
        </div>
      )}
      {data && data.samples.length === 0 && <div className="card"><p className="muted">{t("Aucun échantillon pour l'instant.")}</p></div>}
      {data?.samples.map((s) => (
        <div className="card" key={s.id}>
          <h2>{t("Échantillon du {d}", { d: new Date(s.created_at).toLocaleDateString("fr-FR") })} <span className="badge grey">{s.summary.judged} / {s.size} {t("jugés")}</span></h2>
          <p className="muted">{t("Taux : {r}", { r: pct(s.summary.rate) })} · {t("graine {g}", { g: s.seed })}</p>
          {canJudge && <button className="btn" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>{open === s.id ? t("Masquer") : t("Juger les liens")}</button>}
          {open === s.id && <Items sampleId={s.id} onChange={load} />}
        </div>
      ))}
    </div>
  );
}

function Items({ sampleId, onChange }: { sampleId: string; onChange: () => void }) {
  const t = useT();
  const [items, setItems] = useState<SampleItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { api<{ items: SampleItem[] }>(`/api/precision/samples/${sampleId}`).then((r) => setItems(r.items)).catch((e) => setErr(e.message)); }, [sampleId]);
  useEffect(() => { load(); }, [load]);

  const judge = async (relId: string, verdict: Verdict) => {
    setBusy(relId); setErr(null);
    try { await api(`/api/precision/samples/${sampleId}/judge`, { method: "POST", json: { relationship_id: relId, verdict } }); load(); onChange(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };
  if (err && !items) return <div className="alert error" role="alert">{err}</div>;
  if (!items) return <div aria-busy="true"><div className="skeleton" /></div>;
  return (
    <div>
      {err && <div className="alert error" role="alert">{err}</div>}
      {items.map(({ link, verdict }) => (
        <section key={link.id} style={{ borderTop: "1px solid var(--line-2)", paddingTop: 12, marginTop: 12 }} aria-label={`${link.company.name} → ${link.competitor.name}`}>
          <h3>{link.company.name} → {link.competitor.name} {verdict && <span className="badge blue">{t(verdict === "correct" ? "Jugé correct" : verdict === "incorrect" ? "Jugé incorrect" : "Jugé douteux")}</span>}</h3>
          {link.evidences.map((e) => {
            const href = safeHref(e.source?.url);
            return (
              <p key={e.id}>
                <q>{e.quote}</q><br />
                <small className="muted">{e.reasoning} {href ? <a href={href} target="_blank" rel="noopener noreferrer">{t("Ouvrir la source")}</a> : null}</small>
              </p>
            );
          })}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn small primary" disabled={busy === link.id} onClick={() => judge(link.id, "correct")}>{t("Le lien est juste")}</button>
            <button className="btn small danger" disabled={busy === link.id} onClick={() => judge(link.id, "incorrect")}>{t("Le lien est faux")}</button>
            <button className="btn small" disabled={busy === link.id} onClick={() => judge(link.id, "unclear")}>{t("Je ne peux pas trancher")}</button>
          </div>
        </section>
      ))}
    </div>
  );
}

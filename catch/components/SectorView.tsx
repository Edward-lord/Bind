"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDate, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { THEMES, type SectorItem } from "@/lib/secteur";
import { SIGNAL_LABEL } from "@/lib/signals";
import { IconExternal, IconRefresh } from "./Icons";

export function SectorView() {
  const t = useT();
  const lang = useLang();
  const [theme, setTheme] = useState<string>(THEMES[0].id);
  const [data, setData] = useState<{ items: SectorItem[]; at: number; errors: string[]; cached: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [pressOnly, setPressOnly] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback((refresh = false) => {
    setLoading(true); setErr(null);
    api<{ items: SectorItem[]; at: number; errors: string[]; cached: boolean }>(`/api/secteur?theme=${theme}${refresh ? "&refresh=1" : ""}`).then(setData).catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, [theme]);
  useEffect(() => { setData(null); load(); }, [load]);
  const items = (data?.items ?? []).filter((i) => !pressOnly || i.press);
  return (
    <>
      <div className="tabs" role="tablist">
        {THEMES.map((th) => <button key={th.id} className="tab" role="tab" aria-selected={theme === th.id} onClick={() => setTheme(th.id)}>{t(th.label)}</button>)}
      </div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <label className="check"><input type="checkbox" checked={pressOnly} onChange={(e) => setPressOnly(e.target.checked)} />{t("Presse sectorielle uniquement")}</label>
        <div className="row">
          {data && <span className="small muted">{t("Source : Google Actualités (France)")} · {t("mis à jour")} {fmtDateTime(new Date(data.at).toISOString(), lang)}{data.cached ? ` (${t("cache 30 min")})` : ""}</span>}
          <button className="btn small" onClick={() => load(true)} disabled={loading}><IconRefresh />{t("Actualiser")}</button>
        </div>
      </div>
      {err && <div className="alert error">{err}</div>}
      {data?.errors?.length ? <div className="alert warn small">{t("Certaines sources sont indisponibles")} : {data.errors.join(" · ")}</div> : null}
      <div className="card flush">
        {loading && !data ? <div style={{ padding: 18 }}>{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" />)}</div> : !items.length ? (
          <div className="empty"><strong>{t("Aucune actualité.")}</strong>{pressOnly ? t("Décochez « Presse sectorielle uniquement ».") : t("Réessayez plus tard : Google Actualités est peut-être indisponible.")}</div>
        ) : (
          <ul className="list" style={{ padding: "4px 18px" }}>{items.map((i) => (
            <li key={i.url}>
              <div className="row" style={{ gap: 6, marginBottom: 2 }}>
                <span className="badge grey">{t(SIGNAL_LABEL[i.kind])}</span>
                {i.press && <span className="badge turq">{t("Presse sectorielle")}</span>}
                <span className="small muted">{i.source} · {fmtDate(i.published_at, lang)}</span>
              </div>
              <a href={i.url} target="_blank" rel="noopener noreferrer">{i.title} <IconExternal width={12} height={12} /></a>
            </li>
          ))}</ul>
        )}
      </div>
    </>
  );
}

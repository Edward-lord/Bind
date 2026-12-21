"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./fetcher";
import { useT } from "./I18n";

type Competitor = { id: string; name: string; website: string | null; siren: string | null; divisions: string[]; sectors: string[] };
type Form = { name: string; website: string; siren: string; divisions: string; sectors: string };
const EMPTY: Form = { name: "", website: "", siren: "", divisions: "", sectors: "" };
const split = (s: string) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
const DIVISIONS = ["Moto", "Cargo", "Véhicules"];

export function CompetitorsAdmin({ canEdit }: { canEdit: boolean }) {
  const t = useT();
  const [rows, setRows] = useState<Competitor[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Competitor | null>(null);
  const [delErr, setDelErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api<{ competitors: Competitor[] }>("/api/admin/competitors").then((r) => { setRows(r.competitors); setLoadErr(null); }).catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (editing) nameRef.current?.focus(); }, [editing]);

  const open = (c?: Competitor) => {
    setErr(null); setNotice(null);
    setEditing(c ? c.id : "new");
    setForm(c ? { name: c.name, website: c.website ?? "", siren: c.siren ?? "", divisions: c.divisions.join(", "), sectors: c.sectors.join(", ") } : EMPTY);
  };
  const save = async () => {
    setBusy(true); setErr(null);
    const body = JSON.stringify({ name: form.name, website: form.website || null, siren: form.siren || null, divisions: split(form.divisions), sectors: split(form.sectors) });
    try {
      await api(editing === "new" ? "/api/admin/competitors" : `/api/admin/competitors/${editing}`, { method: editing === "new" ? "POST" : "PATCH", headers: { "content-type": "application/json" }, body });
      setNotice(editing === "new" ? t("Concurrent ajouté.") : t("Concurrent modifié."));
      setEditing(null);
      load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const confirmDelete = async () => {
    if (!toDelete) return;
    setBusy(true); setDelErr(null);
    try {
      await api(`/api/admin/competitors/${toDelete.id}`, { method: "DELETE" });
      setNotice(t("Concurrent supprimé."));
      setToDelete(null);
      load();
    } catch (e) { setDelErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const shown = (rows ?? []).filter((c) => !filter.trim() || [c.name, ...c.divisions, ...c.sectors].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      {notice && <div className="alert ok" role="status">{notice}</div>}
      <div className="card">
        <div style={{ display: "flex", gap: 12, alignItems: "end", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div className="field" style={{ margin: 0, minWidth: 260 }}>
            <label htmlFor="comp-filter">{t("Filtrer par nom, division ou secteur")}</label>
            <input id="comp-filter" className="input" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
          {canEdit && <button className="btn primary" onClick={() => open()}>{t("Ajouter un concurrent")}</button>}
        </div>

        {loadErr && <div className="alert error" role="alert">{loadErr} {t("Rechargez la page ou réessayez plus tard.")}</div>}
        {!rows && !loadErr && <><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></>}
        {rows && rows.length === 0 && (
          <p className="muted">{canEdit ? t("Aucun concurrent pour l'instant. Ajoutez-en un, avec son site officiel, ses divisions et ses secteurs.") : t("Aucun concurrent pour l'instant. Un administrateur doit en ajouter.")}</p>
        )}
        {rows && rows.length > 0 && shown.length === 0 && <p className="muted">{t("Aucun concurrent ne correspond au filtre.")}</p>}
        {shown.length > 0 && (
          <table className="table">
            <thead><tr><th>{t("Nom")}</th><th>{t("Site web")}</th><th>{t("Divisions")}</th><th>{t("Secteurs")}</th>{canEdit && <th><span className="sr-only">{t("Actions")}</span></th>}</tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong>{c.siren && <div className="muted">SIREN {c.siren}</div>}</td>
                  <td>{c.website ? <a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, "")}</a> : "—"}</td>
                  <td>{c.divisions.length ? c.divisions.join(", ") : "—"}</td>
                  <td>{c.sectors.length ? c.sectors.join(", ") : "—"}</td>
                  {canEdit && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="btn small" onClick={() => open(c)} aria-label={t("Modifier {n}", { n: c.name })}>{t("Modifier")}</button>{" "}
                      <button className="btn small danger" onClick={() => { setDelErr(null); setToDelete(c); }} aria-label={t("Supprimer {n}", { n: c.name })}>{t("Supprimer")}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="comp-title">
            <h2 id="comp-title">{editing === "new" ? t("Ajouter un concurrent") : t("Modifier le concurrent")}</h2>
            {err && <div className="alert error" role="alert">{err}</div>}
            <div className="field"><label htmlFor="c-name">{t("Nom")}</label><input id="c-name" ref={nameRef} className="input" value={form.name} onChange={set("name")} /></div>
            <div className="field"><label htmlFor="c-web">{t("Site web officiel")}</label><input id="c-web" className="input" placeholder="exemple.fr" value={form.website} onChange={set("website")} /><small className="muted">{t("Pas de page LinkedIn, Instagram ou Facebook : ces sources ne sont pas collectées.")}</small></div>
            <div className="field"><label htmlFor="c-siren">{t("SIREN (facultatif)")}</label><input id="c-siren" className="input" inputMode="numeric" value={form.siren} onChange={set("siren")} /></div>
            <div className="field"><label htmlFor="c-div">{t("Divisions (séparées par des virgules)")}</label><input id="c-div" className="input" list="divisions" value={form.divisions} onChange={set("divisions")} /><datalist id="divisions">{DIVISIONS.map((d) => <option key={d} value={d} />)}</datalist></div>
            <div className="field"><label htmlFor="c-sec">{t("Secteurs (séparés par des virgules)")}</label><input id="c-sec" className="input" value={form.sectors} onChange={set("sectors")} /></div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setEditing(null)} disabled={busy}>{t("Annuler")}</button>
              <button className="btn primary" onClick={save} disabled={busy || form.name.trim().length < 2}>{busy ? t("Enregistrement…") : t("Enregistrer")}</button>
            </div>
          </div>
        </div>
      )}

      {toDelete && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-desc">
            <h2 id="del-title">{t("Supprimer ce concurrent ?")}</h2>
            <p id="del-desc">{t("« {n} » sera supprimé définitivement. Cette action est enregistrée dans le journal.", { n: toDelete.name })}</p>
            {delErr && <div className="alert error" role="alert">{delErr}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="btn" onClick={() => setToDelete(null)} disabled={busy} autoFocus>{t("Conserver")}</button>
              <button className="btn danger" onClick={confirmDelete} disabled={busy}>{t("Supprimer définitivement")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

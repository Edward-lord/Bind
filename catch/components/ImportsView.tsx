"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDateTime } from "./fetcher";
import { useT } from "./I18n";

type Issue = { niveau: "rejet" | "avertissement"; ligne: number; id?: string; champ?: string; motif: string };
type Report = {
  importId: string; status: "done" | "partial" | "failed"; total: number; created: number; matched: number; rejected: number;
  warnings: number; ignoredTrailing: number; droppedColumns: string[]; issues: Issue[]; error?: string;
};
type Row = { id: string; created_at: string; kind: "accounts" | "contacts"; file_name: string; rows_total: number; rows_matched: number; rows_rejected: number; status: string };

const KIND: Record<string, string> = { accounts: "Comptes", contacts: "Contacts" };
const STATUS: Record<string, [string, string]> = { done: ["Terminé", "green"], partial: ["Partiel", "ocher"], failed: ["Échec", "red"], running: ["En cours", "blue"], queued: ["En attente", "grey"] };

export function ImportsView() {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [kind, setKind] = useState<"accounts" | "contacts">("accounts");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);

  const load = useCallback(() => {
    api<{ imports: Row[] }>("/api/admin/imports").then((r) => { setRows(r.imports); setLoadErr(null); }).catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    if (!file) return;
    setBusy(true); setErr(null); setReport(null);
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    try {
      setReport(await api<Report>("/api/admin/imports", { method: "POST", body: fd }));
      setFile(null);
      load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid-main">
      <div>
        <div className="card">
          <h2>{t("Importer un export SugarCRM")}</h2>
          <p className="muted">{t("Importez d'abord les comptes, puis les contacts. Un réimport met à jour sans créer de doublon. Mots de passe, dates de naissance et accès portail ne sont jamais enregistrés. Le fichier n'est pas conservé.")}</p>
          {err && <div className="alert error" role="alert">{err}</div>}
          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend>{t("Type d'export")}</legend>
            <div className="seg" role="group" aria-label={t("Type d'export")}>
              {(["accounts", "contacts"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(KIND[k])}</button>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="imp-file">{t("Fichier .csv")}</label>
            <input id="imp-file" type="file" accept=".csv,text/csv" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <button className="btn primary" disabled={!file || busy} onClick={send}>{busy ? t("Import en cours…") : t("Importer le fichier")}</button>
        </div>

        {busy && <div className="card" aria-busy="true"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>}
        {report && <ReportCard r={report} kind={kind} />}
      </div>

      <div className="card">
        <h2>{t("Historique des imports")}</h2>
        {loadErr && <div className="alert error" role="alert">{loadErr} {t("Rechargez la page ou réessayez plus tard.")}</div>}
        {!rows && !loadErr && <><div className="skeleton" /><div className="skeleton" /></>}
        {rows && rows.length === 0 && <p className="muted">{t("Aucun import pour l'instant. Déposez l'export des comptes pour commencer.")}</p>}
        {rows && rows.length > 0 && (
          <table className="table">
            <thead><tr><th>{t("Date")}</th><th>{t("Type")}</th><th>{t("Fichier")}</th><th>{t("Lignes")}</th><th>{t("Rejetées")}</th><th>{t("Statut")}</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const [label, tone] = STATUS[r.status] ?? [r.status, "grey"];
                return (
                  <tr key={r.id}>
                    <td>{fmtDateTime(r.created_at)}</td>
                    <td>{t(KIND[r.kind])}</td>
                    <td>{r.file_name}</td>
                    <td>{r.rows_total}</td>
                    <td>{r.rows_rejected}</td>
                    <td><span className={`badge ${tone}`}>{t(label)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ReportCard({ r, kind }: { r: Report; kind: string }) {
  const t = useT();
  const [label, tone] = STATUS[r.status];
  const rejets = r.issues.filter((i) => i.niveau === "rejet");
  const avert = r.issues.filter((i) => i.niveau === "avertissement");
  return (
    <div className="card" role="status">
      <h2>{t("Bilan de l'import")} <span className={`badge ${tone}`}>{t(label)}</span></h2>
      {r.error && <div className="alert error">{t("Import interrompu : {e}. Relancez le même fichier : rien ne sera dupliqué.", { e: r.error })}</div>}
      <ul className="checklist" style={{ listStyle: "none", padding: 0 }}>
        <li>{t("Lignes lues")} : <strong>{r.total}</strong></li>
        <li>{t("Importées (nouvelles)")} : <strong>{r.created}</strong></li>
        <li>{t("Rapprochées (déjà connues, mises à jour)")} : <strong>{r.matched}</strong></li>
        <li>{t("Rejetées")} : <strong>{r.rejected}</strong></li>
        <li>{t("Avertissements")} : <strong>{r.warnings}</strong></li>
        {r.ignoredTrailing > 0 && <li>{t("Lignes d'aide ignorées en fin de fichier")} : <strong>{r.ignoredTrailing}</strong></li>}
        {r.droppedColumns.length > 0 && <li>{t("Colonnes écartées, jamais enregistrées")} : {r.droppedColumns.join(", ")}</li>}
      </ul>
      {kind === "contacts" && rejets.some((i) => /importez d'abord les comptes/.test(i.motif)) && (
        <div className="alert">{t("Des contacts attendent leur compte : importez d'abord l'export des comptes, puis relancez celui des contacts.")}</div>
      )}
      {r.issues.length === 0 && r.status === "done" && <p className="muted">{t("Aucun rejet, aucun avertissement.")}</p>}
      {rejets.length > 0 && <IssueTable title={t("Lignes rejetées")} issues={rejets} />}
      {avert.length > 0 && <IssueTable title={t("Avertissements (la ligne est importée, le champ reste vide)")} issues={avert} />}
    </div>
  );
}

function IssueTable({ title, issues }: { title: string; issues: Issue[] }) {
  const t = useT();
  const shown = issues.slice(0, 200);
  return (
    <details open={issues.length <= 10}>
      <summary><strong>{title}</strong> ({issues.length})</summary>
      <table className="table">
        <thead><tr><th>{t("Ligne")}</th><th>{t("Identifiant CRM")}</th><th>{t("Motif")}</th></tr></thead>
        <tbody>
          {shown.map((i, k) => <tr key={k}><td>{i.ligne}</td><td>{i.id ?? "—"}</td><td>{i.champ ? `${i.champ} : ` : ""}{i.motif}</td></tr>)}
        </tbody>
      </table>
      {issues.length > shown.length && <p className="muted">{t("{n} lignes de plus ne sont pas affichées ; elles sont dans l'historique de l'import.", { n: issues.length - shown.length })}</p>}
    </details>
  );
}

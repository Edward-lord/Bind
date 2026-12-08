"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDateTime } from "./fetcher";
import { useLang, useT } from "./I18n";
import { IconUpload } from "./Icons";

type Summary = { total: number; client: number; prospect_en_cours: number; perdu: number; a_qualifier: number; contacts: number; last_import: { at: string; file: string; accounts: number; contacts: number; sheets: string[]; warnings: string[] } | null };

export function CrmImport() {
  const t = useT();
  const lang = useLang();
  const [s, setS] = useState<Summary | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api<Summary>("/api/crm").then(setS).catch((e) => setMsg({ ok: false, text: e.message })), []);
  useEffect(() => { load(); }, [load]);
  const upload = async () => {
    if (!file) return;
    setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await api<{ accounts: number; contacts: number; warnings: string[] }>("/api/crm", { method: "POST", body: fd });
      setMsg({ ok: true, text: t("Import réussi : {a} comptes, {c} contacts. Les entreprises identifiées ont été rapprochées du CRM.", { a: r.accounts, c: r.contacts }) + (r.warnings.length ? ` ${r.warnings.map((w) => t(w)).join(" ")}` : "") });
      setFile(null);
      load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid-main">
      <div>
        <div className="card">
          <h2>{t("Importer un export SugarCRM")}</h2>
          {msg && <div className={`alert ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</div>}
          <div className="field">
            <label htmlFor="crm-file">{t("Fichier .xlsx ou .csv")}</label>
            <input id="crm-file" type="file" accept=".xlsx,.csv" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <button className="btn primary" disabled={!file || busy} onClick={upload}><IconUpload />{busy ? t("Import en cours…") : t("Importer et remplacer")}</button>
        </div>
        <div className="card">
          <h2>{t("Format attendu")}</h2>
          <ul className="small">
            <li>{t("Un classeur avec une seule feuille est traité comme la liste des comptes (« Accounts »), quel que soit son nom. Colonne Name obligatoire.")}</li>
            <li>{t("Colonnes utilisées si présentes : Type, Prospect Status, Account closed, Sector, Sub-Sector, Billing Town/City, Assigned to.")}</li>
            <li>{t("Feuilles facultatives : Contracts, Opportunities, Revenue line, Contacts.")}</li>
          </ul>
          <h3 style={{ marginTop: 12 }}>{t("Règle de statut")}</h3>
          <ul className="small">
            <li><strong>{t("Client")}</strong> : {t("contrat signé ou en cours, affaire gagnée il y a moins de 3 ans, Type contenant Customer/Client, ou Prospect Status commençant par 7.")}</li>
            <li><strong>{t("Perdu")}</strong> : {t("compte fermé ou Prospect Status 8 ou 9.")}</li>
            <li><strong>{t("Prospect en cours")}</strong> : {t("Prospect Status de 1 à 6.")}</li>
            <li><strong>{t("À qualifier")}</strong> : {t("tous les autres comptes.")}</li>
          </ul>
        </div>
      </div>
      <aside>
        <div className="card">
          <h3>{t("CRM actuel")}</h3>
          {!s ? <div className="skeleton" /> : (
            <dl className="kv" style={{ gridTemplateColumns: "1fr auto" }}>
              <dt>{t("Comptes")}</dt><dd className="mono">{s.total}</dd>
              <dt>{t("Clients")}</dt><dd className="mono">{s.client}</dd>
              <dt>{t("Prospects en cours")}</dt><dd className="mono">{s.prospect_en_cours}</dd>
              <dt>{t("Perdus")}</dt><dd className="mono">{s.perdu}</dd>
              <dt>{t("À qualifier")}</dt><dd className="mono">{s.a_qualifier}</dd>
              <dt>{t("Contacts")}</dt><dd className="mono">{s.contacts}</dd>
            </dl>
          )}
          {s?.last_import && <p className="small muted" style={{ marginTop: 10 }}>{t("Dernier import")} : {s.last_import.file}, {fmtDateTime(s.last_import.at, lang)} ({t("feuilles")} : {s.last_import.sheets.join(", ")})</p>}
        </div>
      </aside>
    </div>
  );
}

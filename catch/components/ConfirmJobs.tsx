"use client";
import { useT } from "./I18n";

/** Estimation avant lancement : « 42 tâches à traiter » + confirmation. */
export function ConfirmJobs({ count, what, empty, onConfirm, onCancel, busy }: { count: number; what: string; empty?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  const t = useT();
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal">
        <h2 id="confirm-title">{t("{n} tâches à traiter", { n: count })}</h2>
        {count === 0 && empty ? <div className="alert">{empty}</div> : <p>{what}</p>}
        <p className="small muted">{t("Chaque tâche est traitée par Claude sur votre abonnement (poste Claude ou mode manuel). Ce qui n'a pas changé n'est jamais réévalué.")}</p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 14 }}>
          <button className="btn" onClick={onCancel}>{count === 0 ? t("Fermer") : t("Annuler")}</button>
          {count > 0 && <button className="btn primary" disabled={busy} onClick={onConfirm}>{t("Lancer")}</button>}
        </div>
      </div>
    </div>
  );
}

"use client";
import { useT } from "./I18n";

export function EvidenceBadge({ status }: { status: string }) {
  const t = useT();
  const map: Record<string, [string, string]> = { client_confirme: ["green", "Client confirmé"], client_probable: ["ocher", "Client probable"], signal_faible: ["grey", "Signal faible"] };
  const [c, l] = map[status] ?? ["grey", status];
  return <span className={`badge ${c}`}>{t(l)}</span>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  const t = useT();
  const map: Record<string, [string, string]> = { haute: ["red", "Haute"], moyenne: ["ocher", "Moyenne"], basse: ["grey", "Basse"] };
  const [c, l] = map[priority] ?? ["grey", priority];
  return <span className={`badge ${c}`}>{t(l)}</span>;
}

export function KindBadge({ kind }: { kind: string }) {
  const t = useT();
  return kind === "risque" ? <span className="badge red">{t("Client commun")}</span> : <span className="badge green">{t("Opportunité")}</span>;
}

export const CAT_STATUS: Record<string, string> = { client: "Client CAT", prospect_en_cours: "Prospect en cours", perdu: "Perdu", a_qualifier: "À qualifier" };

export function CrmBadge({ status, approx }: { status: string | null; approx?: boolean }) {
  const t = useT();
  if (!status) return <span className="badge grey">{t("Absent du CRM")}</span>;
  const c = status === "client" ? "blue" : status === "perdu" ? "red" : status === "prospect_en_cours" ? "ocher" : "grey";
  return (
    <span className={`badge ${c}`} title={approx ? t("Rapprochement approximatif avec le CRM : à vérifier") : undefined}>
      {t(CAT_STATUS[status] ?? status)}
      {approx ? " ≈" : ""}
    </span>
  );
}

export const PIPELINE: [string, string][] = [
  ["a_qualifier", "À qualifier"],
  ["a_contacter", "À contacter"],
  ["contacte", "Contacté"],
  ["rdv", "RDV"],
  ["rejete", "Rejeté"],
];

export function JobStatusBadge({ status }: { status: string }) {
  const t = useT();
  const map: Record<string, [string, string]> = { en_attente: ["ocher", "En attente de Claude"], en_cours: ["blue", "En cours"], terminee: ["green", "Terminée"], erreur: ["red", "Erreur"] };
  const [c, l] = map[status] ?? ["grey", status];
  return <span className={`badge ${c}`}>{t(l)}</span>;
}

import { ImportsView } from "@/components/ImportsView";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function ImportsPage() {
  const t = await getT();
  const user = await currentUser();
  if (!can(user?.role, "manage_imports")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Imports CRM")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée aux administrateurs. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Imports CRM")}</h1><p>{t("Comptes et contacts SugarCRM : bilan des lignes importées, rapprochées et rejetées.")}</p></div></div>
      <ImportsView />
    </>
  );
}

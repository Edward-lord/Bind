import { ActionsView } from "@/components/ActionsView";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  const user = await currentUser();
  if (!can(user?.role, "manage_actions")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Mes actions")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée à certains profils. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Mes actions")}</h1><p>{t("Actions commerciales dont vous êtes responsable, par échéance.")}</p></div></div>
      <ActionsView />
    </>
  );
}

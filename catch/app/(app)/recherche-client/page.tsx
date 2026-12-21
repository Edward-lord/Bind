import { ClientSearch } from "@/components/ClientSearch";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  const user = await currentUser();
  if (!can(user?.role, "search_client")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Recherche par client")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée à certains profils. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Recherche par client")}</h1><p>{t("Saisissez un nom, ou collez une liste (un nom par ligne). CATch cherche chaque nom dans le CRM et vous propose l'entreprise ; en cas de doute, c'est vous qui choisissez.")}</p></div></div>
      <ClientSearch canExport={can(user?.role, "export_prospecting")} />
    </>
  );
}

import { CollectView } from "@/components/CollectView";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  const user = await currentUser();
  if (!can(user?.role, "launch_collect")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Recherche par concurrent")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée à certains profils. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Recherche par concurrent")}</h1><p>{t("Trouvez les entreprises clientes d'un concurrent à partir de sources publiques vérifiées.")}</p></div></div>
      <CollectView />
    </>
  );
}

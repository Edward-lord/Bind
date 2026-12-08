import { SignalsView } from "@/components/SignalsView";
import { getT } from "@/lib/i18n-server";

export default async function SignauxPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head"><div><h1>{t("Signaux")}</h1><p>{t("Mouvements des concurrents sur les 90 derniers jours : acquisitions, nominations, recrutements, nouveaux sites, contrats.")}</p></div></div>
      <SignalsView />
    </>
  );
}

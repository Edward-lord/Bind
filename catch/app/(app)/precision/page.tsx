import { PrecisionView } from "@/components/PrecisionView";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  const user = await currentUser();
  const canJudge = can(user?.role, "judge_sample");
  if (!canJudge && !can(user?.role, "read_audit")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Mesure de fiabilité")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée à certains profils. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Mesure de fiabilité")}</h1><p>{t("Un échantillon de liens confirmés est jugé par une personne indépendante ; le taux de liens justes est calculé ici.")}</p></div></div>
      <PrecisionView canCreate={can(user?.role, "measure_precision")} canJudge={canJudge} />
    </>
  );
}

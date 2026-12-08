import { Suspense } from "react";
import { CompanyProfile } from "@/components/CompanyProfile";
import { getT } from "@/lib/i18n-server";

export default async function RecherchePage() {
  const t = await getT();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("Fiche entreprise")}</h1>
          <p>{t("Saisissez une entreprise : registre, CRM, concurrents avec qui elle travaille, actualités, décideurs à contacter et plan de prospection prêt à l'emploi.")}</p>
        </div>
      </div>
      <Suspense><CompanyProfile /></Suspense>
    </>
  );
}

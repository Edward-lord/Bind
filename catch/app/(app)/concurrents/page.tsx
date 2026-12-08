import { CompetitorsView } from "@/components/CompetitorsView";
import { getT } from "@/lib/i18n-server";

export default async function ConcurrentsPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("Concurrents")}</h1>
          <p>{t("Ajoutez les concurrents à suivre, collectez les sources publiques puis lancez l'analyse par Claude.")}</p>
        </div>
      </div>
      <CompetitorsView />
    </>
  );
}

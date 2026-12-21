import { CompetitorsAdmin } from "@/components/CompetitorsAdmin";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function AdminConcurrentsPage() {
  const t = await getT();
  const user = await currentUser();
  return (
    <>
      <div className="page-head"><div><h1>{t("Concurrents")}</h1><p>{t("Les concurrents suivis, par division et par secteur. Seul un administrateur les modifie.")}</p></div></div>
      <CompetitorsAdmin canEdit={can(user?.role, "manage_competitors")} />
    </>
  );
}

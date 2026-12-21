import { MapDashboard } from "@/components/MapDashboard";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  return (
    <>
      <div className="page-head"><div><h1>{t("Carte et tableau de bord")}</h1><p>{t("Les entreprises par situation commerciale. Chaque couleur est doublée d'une forme ; la liste sous la carte donne les mêmes informations.")}</p></div></div>
      <MapDashboard />
    </>
  );
}

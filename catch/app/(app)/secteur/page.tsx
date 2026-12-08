import { SectorView } from "@/components/SectorView";
import { getT } from "@/lib/i18n-server";

export default async function SecteurPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head"><div><h1>{t("Veille secteur")}</h1><p>{t("Marchés, réglementations, acteurs, logistique et salons : actualités France, presse sectorielle en priorité.")}</p></div></div>
      <SectorView />
    </>
  );
}

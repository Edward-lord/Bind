import { CrmImport } from "@/components/CrmImport";
import { getT } from "@/lib/i18n-server";

export default async function CrmPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head"><div><h1>{t("Export CRM")}</h1><p>{t("Importez un export SugarCRM (.xlsx ou .csv). L'import remplace les comptes et contacts précédents.")}</p></div></div>
      <CrmImport />
    </>
  );
}

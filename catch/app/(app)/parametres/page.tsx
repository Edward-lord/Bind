import { SettingsView } from "@/components/SettingsView";
import { getT } from "@/lib/i18n-server";

export default async function ParametresPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head"><div><h1>{t("Paramètres")}</h1><p>{t("Configuration, poste Claude, profil CAT transmis à l'IA, clients déclarés et langue.")}</p></div></div>
      <SettingsView />
    </>
  );
}

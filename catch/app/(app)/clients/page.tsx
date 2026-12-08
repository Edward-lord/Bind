import { Suspense } from "react";
import { ClientsView } from "@/components/ClientsView";
import { getT } from "@/lib/i18n-server";

export default async function ClientsPage() {
  const t = await getT();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("Clients")}</h1>
          <p>{t("Clients de nos concurrents, déduits de preuves publiques et rapprochés du CRM : comptes à conquérir et clients communs à défendre.")}</p>
        </div>
      </div>
      <Suspense><ClientsView /></Suspense>
    </>
  );
}

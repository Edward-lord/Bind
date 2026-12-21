import { LinksReview } from "@/components/LinksReview";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";
import { getT } from "@/lib/i18n-server";

export default async function Page() {
  const t = await getT();
  const user = await currentUser();
  if (!can(user?.role, "review_link")) {
    return (
      <>
        <div className="page-head"><div><h1>{t("Validation des liens")}</h1></div></div>
        <div className="alert error" role="alert">{t("Cette page est réservée à certains profils. Demandez l'accès à votre administrateur CATch.")}</div>
      </>
    );
  }
  return (
    <>
      <div className="page-head"><div><h1>{t("Validation des liens")}</h1><p>{t("Chaque lien client ↔ concurrent est validé par une personne avant tout usage commercial.")}</p></div></div>
      <LinksReview />
    </>
  );
}

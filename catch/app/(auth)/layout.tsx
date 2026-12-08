import { getT } from "@/lib/i18n-server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <div className="auth">
      <aside className="auth-panel">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src="/brand/logo-cat-pastille.png" alt="Groupe CAT" />
        <h1>CATch</h1>
        <p>{t("Veille concurrentielle et prospection — Cargo France & MOTObyCAT.")}</p>
        <p className="small">{t("Les déductions sont des hypothèses étayées par des preuves, jamais des certitudes.")}</p>
        <div className="foot">{t("Usage interne · confidentiel — Groupe CAT")}</div>
      </aside>
      <main className="auth-form">{children}</main>
    </div>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "./I18n";
import { ClerkSignOut } from "./ClerkSignOut";
import { IconDashboard, IconBuilding, IconUsers, IconTarget, IconSignal, IconNews, IconUpload, IconSettings, IconLogout } from "./Icons";

const MAIN = [
  { href: "/", label: "Tableau de bord", icon: IconDashboard },
  { href: "/recherche", label: "Fiche entreprise", icon: IconBuilding },
  { href: "/carte", label: "Carte et tableau de bord", icon: IconBuilding },
  { href: "/clients", label: "Clients", icon: IconUsers },
  { href: "/concurrents", label: "Concurrents", icon: IconTarget },
  { href: "/signaux", label: "Signaux", icon: IconSignal },
  { href: "/secteur", label: "Veille secteur", icon: IconNews },
];
const CONFIG = [
  { href: "/crm", label: "Export CRM", icon: IconUpload },
  { href: "/parametres", label: "Paramètres", icon: IconSettings },
];

export function Sidebar({ unseenSignals, authMode = "legacy", canImport = false, canCollect = false, canReview = false, canMeasure = false, canAct = false, canSearch = false }: { unseenSignals: number; authMode?: "clerk" | "legacy"; canImport?: boolean; canCollect?: boolean; canReview?: boolean; canMeasure?: boolean; canAct?: boolean; canSearch?: boolean }) {
  const t = useT();
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const work = [
    ...(canCollect ? [{ href: "/collecte", label: "Recherche par concurrent", icon: IconTarget }] : []),
    ...(canReview ? [{ href: "/liens", label: "Validation des liens", icon: IconUsers }] : []),
    ...(canSearch ? [{ href: "/recherche-client", label: "Recherche par client", icon: IconBuilding }] : []),
    ...(canAct ? [{ href: "/actions", label: "Mes actions", icon: IconTarget }] : []),
    ...(canMeasure ? [{ href: "/precision", label: "Mesure de fiabilité", icon: IconSignal }] : []),
  ];
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };
  return (
    <aside className="sidebar" aria-label={t("Navigation principale")}>
      <div className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-cat-pastille.png" alt="" />
        <div>
          <div className="brand-name">CATch</div>
          <div className="brand-sub">Cargo France · MOTObyCAT</div>
        </div>
      </div>
      <nav className="nav">
        {MAIN.map(({ href, label, icon: I }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>
            <I />
            {t(label)}
            {href === "/signaux" && unseenSignals > 0 && <span className="count" aria-label={t("{n} nouveaux signaux", { n: unseenSignals })}>{unseenSignals}</span>}
          </Link>
        ))}
        {work.map(({ href, label, icon: I }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>
            <I />
            {t(label)}
          </Link>
        ))}
        <div className="nav-section">{t("Configuration")}</div>
        {(canImport ? [{ href: "/imports", label: "Imports CRM", icon: IconUpload }, { href: "/administration/concurrents", label: "Gérer les concurrents", icon: IconTarget }, ...CONFIG] : CONFIG).map(({ href, label, icon: I }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>
            <I />
            {t(label)}
          </Link>
        ))}
        {authMode === "clerk" ? (
          <ClerkSignOut />
        ) : (
          <button className="navlink" onClick={logout}>
            <IconLogout />
            {t("Se déconnecter")}
          </button>
        )}
      </nav>
      <div className="sidebar-foot">
        <p>{t("Les déductions sont des hypothèses étayées par des preuves, jamais des certitudes.")}</p>
        <p style={{ margin: 0 }}><span className="kbd">Ctrl</span> + <span className="kbd">K</span> {t("recherche rapide")}</p>
      </div>
    </aside>
  );
}

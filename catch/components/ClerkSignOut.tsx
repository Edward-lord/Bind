"use client";
import { useClerk } from "@clerk/nextjs";
import { useT } from "./I18n";
import { IconLogout } from "./Icons";

/** Déconnexion Clerk (à n'afficher que sous ClerkProvider). */
export function ClerkSignOut() {
  const t = useT();
  const { signOut } = useClerk();
  return (
    <button className="navlink" onClick={() => signOut({ redirectUrl: "/sign-in" })}>
      <IconLogout />
      {t("Se déconnecter")}
    </button>
  );
}

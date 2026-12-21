import { getT } from "@/lib/i18n-server";
import { currentAuthMode } from "@/lib/auth";
import { ClerkSignOut } from "@/components/ClerkSignOut";

const MESSAGES: Record<string, string> = {
  no_profile: "Votre compte n'est pas activé. L'accès à CATch se fait sur invitation : contactez un administrateur.",
  mfa_required: "Le double facteur est obligatoire. Activez-le dans votre compte, puis reconnectez-vous.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ motif?: string }> }) {
  const t = await getT();
  const { motif } = await searchParams;
  const message = MESSAGES[motif ?? ""] ?? "Accès refusé.";
  return (
    <div>
      <h1>{t("Accès refusé")}</h1>
      <p style={{ marginTop: 12 }}>{t(message)}</p>
      {currentAuthMode() === "clerk" && <ClerkSignOut />}
    </div>
  );
}

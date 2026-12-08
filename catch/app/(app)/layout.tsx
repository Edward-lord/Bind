import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { Sidebar } from "@/components/Sidebar";
import { Assistant } from "@/components/Assistant";
import { CommandPalette } from "@/components/CommandPalette";
import { getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  if (!env("SUPABASE_URL") || !env("SUPABASE_SERVICE_ROLE_KEY") || !env("SESSION_SECRET")) {
    return (
      <main className="content">
        <h1>CATch</h1>
        <div className="alert error" style={{ marginTop: 16 }}>{t("Configuration incomplète : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et SESSION_SECRET doivent être définies dans Vercel (Settings → Environment Variables). Voir le README.")}</div>
      </main>
    );
  }
  const user = await currentUser();
  if (!user) redirect("/login");
  let unseen = 0;
  try {
    unseen = (await db().from("signals").select("id", { count: "exact", head: true }).eq("seen", false)).count ?? 0;
  } catch { /* non bloquant */ }
  return (
    <div className="shell">
      <Sidebar unseenSignals={unseen} />
      <div className="main">
        <main className="content" id="contenu">{children}</main>
        <footer className="app-footer">{t("Usage interne · confidentiel — Groupe CAT")}</footer>
      </div>
      <Assistant />
      <CommandPalette />
    </div>
  );
}

import { redirect } from "next/navigation";
import { currentAuthMode, resolveAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { can } from "@/lib/access";
import { Sidebar } from "@/components/Sidebar";
import { Assistant } from "@/components/Assistant";
import { CommandPalette } from "@/components/CommandPalette";
import { getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const mode = currentAuthMode();
  if (!env("SUPABASE_URL") || !env("SUPABASE_SERVICE_ROLE_KEY") || (mode === "legacy" && !env("SESSION_SECRET"))) {
    return (
      <main className="content">
        <h1>CATch</h1>
        <div className="alert error" style={{ marginTop: 16 }}>{t("Configuration incomplète : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et SESSION_SECRET doivent être définies dans Vercel (Settings → Environment Variables). Voir le README.")}</div>
      </main>
    );
  }
  const state = await resolveAuth();
  if (state.kind === "anonymous") redirect(mode === "clerk" ? "/sign-in" : "/login");
  if (state.kind !== "ok") redirect(`/acces-refuse?motif=${state.kind}`);
  let unseen = 0;
  try {
    unseen = (await db().from("signals").select("id", { count: "exact", head: true }).eq("seen", false)).count ?? 0;
  } catch { /* non bloquant */ }
  return (
    <div className="shell">
      <a className="skip-link" href="#contenu">{t("Aller au contenu")}</a>
      <Sidebar unseenSignals={unseen} authMode={mode} canImport={can(state.user.role, "manage_imports")} canCollect={can(state.user.role, "launch_collect")} canReview={can(state.user.role, "review_link")} canAct={can(state.user.role, "manage_actions")} canSearch={can(state.user.role, "search_client")} canMeasure={can(state.user.role, "judge_sample") || can(state.user.role, "read_audit")} />
      <div className="main">
        <main className="content" id="contenu">{children}</main>
        <footer className="app-footer">{t("Usage interne · confidentiel — Groupe CAT")}</footer>
      </div>
      <Assistant />
      <CommandPalette />
    </div>
  );
}

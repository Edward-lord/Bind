import { CompanySheet } from "@/components/CompanySheet";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/access";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  return <CompanySheet id={id} canNote={can(user?.role, "write_notes")} canAct={can(user?.role, "manage_actions")} canSearch={can(user?.role, "search_client")} userId={user?.id ?? null} isAdmin={user?.role === "admin"} />;
}

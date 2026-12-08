import { CompetitorDetail } from "@/components/CompetitorDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CompetitorDetail id={id} />;
}

// Lecture des données de la carte (P4-6). Lecture seule.
import "server-only";
import { db, must, selectAll } from "./db";
import { buildMap, type MapRaw } from "./map-data";

export async function loadMap() {
  const c = db();
  const [statuses, companies, sites, links, pending] = await Promise.all([
    selectAll<MapRaw["statuses"][number]>((a, b) => c.from("company_status").select("company_id, name, classification").range(a, b)),
    selectAll<MapRaw["companies"][number]>((a, b) => c.from("companies").select("id, sector").range(a, b)),
    selectAll<MapRaw["sites"][number]>((a, b) => c.from("sites").select("id, company_id, site_type, city, latitude, longitude").not("latitude", "is", null).range(a, b)),
    selectAll<{ company_id: string; competitors: { id: string; name: string; divisions: string[] } | null }>((a, b) => c.from("relationships").select("company_id, competitors(id, name, divisions)").neq("review", "rejected").range(a, b)),
    c.from("relationships").select("id", { count: "exact", head: true }).eq("review", "pending"),
  ]);
  const built = buildMap({
    statuses, companies, sites,
    links: links.filter((l) => l.competitors).map((l) => ({ company_id: l.company_id, competitor: l.competitors! })),
  });
  must(pending, "les liens");
  return { ...built, pendingLinks: pending.count ?? 0 };
}

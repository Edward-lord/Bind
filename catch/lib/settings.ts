import "server-only";
import { db, must } from "./db";

export const DEFAULT_CAT_PROFILE = `Groupe CAT — logisticien européen de la filière automobile et des véhicules (Cargo France).
Métiers en France : transport de véhicules neufs et d'occasion (porte-voitures), transport routier FTL/LTL de pièces et de colis industriels,
logistique de pièces de rechange et d'après-vente, entreposage (warehousing), cross-dock et hubs, préparation de véhicules (PDI/PPO),
flux inbound/outbound usine, multimodal (rail, mer), douane. Pôle MOTObyCAT : logistique dédiée aux deux-roues (transport, stockage, préparation).
Clients types : constructeurs et importateurs automobiles, camions et remorques, machinisme agricole, deux-roues, engins industriels, nautisme.
Objectif RACE 2030 : croissance du warehousing et diversification hors automobile.`;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const res = await db().from("settings").select("value").eq("key", key).maybeSingle();
  const row = must(res, "paramètres") as { value: T } | null;
  return row ? row.value : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  must(await db().from("settings").upsert({ key, value, updated_at: new Date().toISOString() }), "paramètres");
}

export async function getCatProfile(): Promise<string> {
  return getSetting<string>("cat_profile", DEFAULT_CAT_PROFILE);
}

export async function getManualClients(): Promise<string[]> {
  return getSetting<string[]>("cat_clients", []);
}

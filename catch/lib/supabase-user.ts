import "server-only";
import { auth } from "@clerk/nextjs/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

/**
 * Client Supabase qui agit AU NOM de l'utilisateur connecté : le jeton de session Clerk est transmis à Supabase
 * (fournisseur d'authentification tiers), donc les policies RLS par rôle s'appliquent. À préférer à `db()` (clé de service)
 * pour toute lecture ou écriture faite pour un utilisateur ; `db()` reste réservé aux traitements serveur.
 */
export function userDb(): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    accessToken: async () => (await auth()).getToken(),
  });
}

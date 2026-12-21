// Chemins accessibles sans session. Sans Clerk (transitoire), les pages et API de l'ancienne authentification restent ouvertes.
import type { AuthMode } from "./access";

const CLERK_PAGES = ["/sign-in", "/sign-up", "/acces-refuse"];
const LEGACY_PAGES = ["/login", "/forgot", "/reset"];
const LEGACY_API = ["/api/auth/login", "/api/auth/signup", "/api/auth/forgot", "/api/auth/reset"];

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");

export function isPublicPath(path: string, mode: AuthMode = "legacy"): boolean {
  // Poste Claude : exige son propre jeton (WORKER_TOKEN), dans les deux modes.
  if (under(path, "/api/jobs")) return true;
  if (mode === "clerk") {
    // Les routes de l'ancienne authentification ne sont jamais publiques avec Clerk (pas de contournement par mot de passe).
    return CLERK_PAGES.some((p) => under(path, p)) || path === "/api/webhooks/clerk";
  }
  return LEGACY_PAGES.includes(path) || LEGACY_API.includes(path);
}

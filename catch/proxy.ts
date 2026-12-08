// Protège toutes les pages et API sauf les pages d'authentification et les routes du poste Claude
// (/api/jobs/*, qui exigent leur propre jeton WORKER_TOKEN).
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

const PUBLIC_PAGES = ["/login", "/forgot", "/reset"];
const PUBLIC_API = ["/api/auth/login", "/api/auth/signup", "/api/auth/forgot", "/api/auth/reset"];

export function isPublicPath(path: string): boolean {
  if (PUBLIC_PAGES.includes(path)) return true;
  if (PUBLIC_API.includes(path)) return true;
  if (path.startsWith("/api/jobs/") || path === "/api/jobs") return true;
  return false;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (isPublicPath(path)) return NextResponse.next();
  const secret = process.env.SESSION_SECRET ?? "";
  const user = secret ? await verifySession(req.cookies.get(SESSION_COOKIE)?.value, secret) : null;
  if (user) return NextResponse.next();
  if (path.startsWith("/api/")) {
    return NextResponse.json({ error: secret ? "Session expirée : reconnectez-vous." : "Configuration incomplète : SESSION_SECRET manquant." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = path !== "/" ? `?next=${encodeURIComponent(path + req.nextUrl.search)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|brand/|fonts/|robots.txt).*)"],
};

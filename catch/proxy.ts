// Protège toutes les pages et API. Avec Clerk : session Clerk obligatoire (le rôle, le profil actif et le double
// facteur sont ensuite vérifiés côté serveur par lib/auth.ts). Sans Clerk (transitoire) : ancienne session signée.
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authMode } from "./lib/access";
import { isPublicPath } from "./lib/public-paths";
import { SESSION_COOKIE, verifySession } from "./lib/session";

const mode = () => authMode({ CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY });

const clerk = clerkMiddleware(async (auth, req) => {
  const path = req.nextUrl.pathname;
  if (isPublicPath(path, "clerk")) return;
  const a = await auth();
  if (a.userId) return;
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Session expirée : reconnectez-vous." }, { status: 401 });
  return a.redirectToSignIn({ returnBackUrl: req.url });
});

async function legacy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (isPublicPath(path, "legacy")) return NextResponse.next();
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

export async function proxy(req: NextRequest, evt: NextFetchEvent) {
  return mode() === "clerk" ? clerk(req, evt) : legacy(req);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|brand/|fonts/|robots.txt).*)"],
};

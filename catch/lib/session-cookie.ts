import "server-only";
import { NextResponse } from "next/server";
import { requireEnv } from "./env";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "./session";

export async function withSession(res: NextResponse, userId: string): Promise<NextResponse> {
  const token = await signSession(userId, requireEnv("SESSION_SECRET"));
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
  return res;
}

export function clearSession(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}

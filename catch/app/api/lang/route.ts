import { NextResponse } from "next/server";
import { LANG_COOKIE, normalizeLang } from "@/lib/i18n-core";

export async function POST(req: Request) {
  const { lang } = (await req.json().catch(() => ({}))) as { lang?: string };
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LANG_COOKIE, normalizeLang(lang), { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  return res;
}

// Session : cookie httpOnly signé HMAC-SHA256 au format userId.expiration.signature (14 jours).
import { hmacSha256, timingSafeEqualStr } from "./crypto";

export const SESSION_COOKIE = "catch_session";
export const SESSION_DAYS = 14;

export async function signSession(userId: string, secret: string, now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const payload = `${userId}.${exp}`;
  return `${payload}.${await hmacSha256(secret, payload)}`;
}

export async function verifySession(token: string | undefined | null, secret: string, now = Date.now()): Promise<string | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expStr, sig] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^\d+$/.test(expStr)) return null;
  const expected = await hmacSha256(secret, `${userId}.${expStr}`);
  if (!timingSafeEqualStr(sig, expected)) return null;
  if (Number(expStr) * 1000 < now) return null;
  return userId;
}

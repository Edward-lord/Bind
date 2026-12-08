// Hachage des mots de passe : scrypt (N=16384, r=8, p=1), sel aléatoire, format scrypt$sel$hash.
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";

const KEYLEN = 64;

function scryptAsync(pw: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(pw.normalize("NFKC"), salt, KEYLEN, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, saltB64, keyB64] = (stored ?? "").split("$");
  if (algo !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scryptAsync(pw, Buffer.from(saltB64, "base64"));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export const MIN_PASSWORD = 8;

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

/** Création de compte : code d'accès équipe OU domaine autorisé. */
export function signupAllowed(email: string, code: string | undefined, appPassword: string | undefined, allowedDomains: string | undefined): boolean {
  const domains = (allowedDomains ?? "").split(",").map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (domains.length && domains.includes(domain)) return true;
  if (!appPassword || !code) return false;
  const a = Buffer.from(code), b = Buffer.from(appPassword);
  return a.length === b.length && timingSafeEqual(a, b);
}

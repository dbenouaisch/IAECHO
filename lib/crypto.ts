import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Clé de signature des sessions, dérivée de secrets déjà présents (aucune variable à ajouter). */
export function signingKey(): string {
  return sha256(`echo-signing:${process.env.ECHO_ADMIN_PASSWORD || ""}:${process.env.DATABASE_URL || process.env.POSTGRES_URL || ""}`);
}

export const sign = (payload: string) => createHmac("sha256", signingKey()).update(payload).digest("base64url");

export function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Jeton ou identifiant aléatoire, sûr pour une URL. */
export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

/** Mot de passe lisible : 4 groupes de 4 caractères sans ambiguïté (0/O, 1/l). */
export function randomPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = randomBytes(16);
  const c = Array.from(b, (x) => alphabet[x % alphabet.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12, 16)}`;
}

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: scryptSync(pw, salt, 32).toString("hex") };
}

export function verifyPassword(pw: string, salt: string, hash: string) {
  return same(scryptSync(pw, salt, 32).toString("hex"), hash);
}

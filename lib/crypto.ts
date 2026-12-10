import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;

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

/** Asynchrone : le calcul (volontairement lent) ne bloque pas les autres requêtes du serveur. */
export async function verifyPassword(pw: string, salt: string, hash: string): Promise<boolean> {
  return same((await scryptAsync(pw, salt, 32)).toString("hex"), hash);
}

/** Chiffrement AES-256-GCM des secrets stockés en base (clé dérivée des secrets du serveur). */
function encKey() {
  // Clé fixée (migration vers un autre serveur) : 64 caractères hexadécimaux. Garde lisibles les secrets chiffrés avant le changement de base
  // (jeton « Envoyer maintenant », mot de passe SMTP) ; deploy/reprendre-neon.sh la calcule à partir de l'ancienne adresse de base.
  const fixe = (process.env.ECHO_CLE_SECRETS || "").trim();
  if (/^[0-9a-f]{64}$/i.test(fixe)) return Buffer.from(fixe, "hex");
  return createHash("sha256").update(`echo-enc:${process.env.ECHO_ADMIN_PASSWORD || ""}:${process.env.DATABASE_URL || process.env.POSTGRES_URL || ""}`).digest();
}
export function chiffrer(clair: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(clair, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}
export function dechiffrer(enc: string): string | null {
  try {
    const [iv, tag, data] = enc.split(".").map((x) => Buffer.from(x, "base64url"));
    const d = createDecipheriv("aes-256-gcm", encKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

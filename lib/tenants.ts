import { timingSafeEqual } from "node:crypto";
import { sha256 } from "./crypto";
import { ensureSchema, sql } from "./db";

export type Tenant = { id: number; slug: string; nom: string };

/** Nom de la variable d'environnement qui porte le jeton d'un client. ideal-audition → ECHO_TOKEN_IDEAL_AUDITION */
export function tokenEnvName(slug: string): string {
  return "ECHO_TOKEN_" + slug.toUpperCase().replace(/[^A-Z0-9]/g, "_");
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function listTenants(): Promise<(Tenant & { actif: boolean })[]> {
  await ensureSchema();
  return (await sql()`SELECT id, slug, nom, actif FROM tenants ORDER BY id`) as (Tenant & { actif: boolean })[];
}

function clean(v: string | undefined): string {
  return (v || "").trim().replace(/^["']|["']$/g, "").trim();
}

/** Retrouve le client à partir du jeton envoyé par le connecteur Claude. */
export async function tenantFromToken(token: string | undefined): Promise<Tenant | null> {
  const tenants = await listTenants();
  if (!token) {
    console.warn("[echo-auth] refus : aucun jeton reçu (en-tête Authorization ou x-api-key absent)");
    return null;
  }
  // 1) Jeton géré dans la console : comparé par empreinte, jamais stocké en clair.
  const byHash = (await sql()`SELECT id, slug, nom FROM tenants WHERE actif AND token_hash = ${sha256(token)}`) as Tenant[];
  if (byHash.length) return byHash[0];
  // 2) Repli : variable d'environnement ECHO_TOKEN_<SLUG> (premiers clients).
  for (const t of tenants) {
    if (!t.actif) continue;
    const expected = clean(process.env[tokenEnvName(t.slug)]);
    if (expected.length >= 32 && sameSecret(token, expected)) {
      return { id: t.id, slug: t.slug, nom: t.nom };
    }
  }
  // Diagnostic sans secret : longueurs seulement.
  const attendues = tenants.map((t) => `${t.slug}=${clean(process.env[tokenEnvName(t.slug)]).length}`).join(", ");
  console.warn(`[echo-auth] refus : jeton reçu de ${token.length} caractères, aucun client ne correspond (longueurs attendues : ${attendues})`);
  return null;
}

/** Jeton envoyé par le connecteur : « Authorization: Bearer <jeton> », « Authorization: <jeton> » ou « x-api-key: <jeton> ». */
export function bearer(req: Request): string | undefined {
  const auth = clean(req.headers.get("authorization") || "");
  if (auth) {
    const m = auth.match(/^Bearer\s+(.+)$/i);
    const v = clean(m ? m[1] : auth);
    if (v) return v;
  }
  const key = clean(req.headers.get("x-api-key") || "");
  return key || undefined;
}

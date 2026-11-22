import { timingSafeEqual } from "node:crypto";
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

/** Retrouve le client à partir du jeton envoyé par le connecteur Claude (en-tête Authorization: Bearer …). */
export async function tenantFromToken(token: string | undefined): Promise<Tenant | null> {
  if (!token || token.length < 32) return null;
  for (const t of await listTenants()) {
    if (!t.actif) continue;
    const expected = process.env[tokenEnvName(t.slug)];
    if (expected && expected.length >= 32 && sameSecret(token, expected)) {
      return { id: t.id, slug: t.slug, nom: t.nom };
    }
  }
  return null;
}

export function bearer(req: Request): string | undefined {
  const h = req.headers.get("authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : undefined;
}

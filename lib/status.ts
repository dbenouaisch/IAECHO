import { databaseUrl, sql } from "./db";
import { listTenants, tokenEnvName } from "./tenants";

export type Status = {
  ok: boolean;
  base: "absente" | "ok" | "erreur";
  erreur?: string;
  clients: { slug: string; nom: string; actif: boolean; variable_jeton: string; jeton_configure: boolean }[];
};

/** État du serveur, sans aucun secret : sert à la page d'accueil et à /api/health. */
export async function getStatus(): Promise<Status> {
  if (!databaseUrl()) return { ok: false, base: "absente", clients: [] };
  try {
    const tenants = await listTenants();
    const enBase = new Set(((await sql()`SELECT slug FROM tenants WHERE token_hash IS NOT NULL`) as { slug: string }[]).map((r) => r.slug));
    const clients = tenants.map((t) => {
      const v = tokenEnvName(t.slug);
      return { slug: t.slug, nom: t.nom, actif: t.actif, variable_jeton: enBase.has(t.slug) ? "console" : v,
        jeton_configure: enBase.has(t.slug) || (process.env[v] || "").trim().length >= 32 };
    });
    return { ok: clients.some((c) => c.jeton_configure), base: "ok", clients };
  } catch (e) {
    return { ok: false, base: "erreur", erreur: (e as Error).message, clients: [] };
  }
}

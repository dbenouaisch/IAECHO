import { neon } from "@neondatabase/serverless";
import seedIdealAudition from "../seed/ideal-audition.json";
import histIdealAudition from "../seed/ideal-audition-historique.json";

type Sql = ReturnType<typeof neon>;

let client: Sql | null = null;

export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

export function sql(): Sql {
  if (!client) {
    const url = databaseUrl();
    if (!url) {
      throw new Error(
        "Base non configurée : ajoutez une base Postgres (Neon) au projet Vercel, elle crée DATABASE_URL.",
      );
    }
    client = neon(url);
  }
  return client;
}

type HistSeed = { date_envoi: string; theme?: string; titre: string; url?: string; source?: string; score?: number;
  impact_type?: string; impact_niveau?: string; destinataires?: string[] };

const SEEDS: { slug: string; nom: string; config: unknown; historique?: HistSeed[] }[] = [
  { slug: "ideal-audition", nom: "Ideal Audition", config: seedIdealAudition, historique: histIdealAudition as HistSeed[] },
];

let ready: Promise<void> | null = null;

/** Crée les tables et le premier client au premier appel. Sans effet ensuite. */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = migrate().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

async function migrate(): Promise<void> {
  const q = sql();
  await q`CREATE TABLE IF NOT EXISTS tenants (
    id serial PRIMARY KEY,
    slug text UNIQUE NOT NULL,
    nom text NOT NULL,
    actif boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE TABLE IF NOT EXISTS configs (
    id serial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    version int NOT NULL,
    statut text NOT NULL CHECK (statut IN ('brouillon','publie','archive')),
    data jsonb NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, version)
  )`;
  await q`CREATE TABLE IF NOT EXISTS historique (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    date_envoi timestamptz NOT NULL DEFAULT now(),
    theme text,
    titre text NOT NULL,
    url text,
    source text,
    score int,
    impact_type text,
    impact_niveau text,
    resume text,
    destinataires text[]
  )`;
  await q`CREATE INDEX IF NOT EXISTS historique_tenant_date ON historique (tenant_id, date_envoi DESC)`;
  await q`CREATE TABLE IF NOT EXISTS executions (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    mode text NOT NULL,
    statut text NOT NULL,
    articles_collectes int,
    articles_retenus int,
    mails_envoyes int,
    duree_secondes int,
    resume text,
    erreur text,
    details jsonb
  )`;
  await q`CREATE INDEX IF NOT EXISTS executions_tenant_date ON executions (tenant_id, created_at DESC)`;

  for (const s of SEEDS) {
    const rows = (await q`INSERT INTO tenants (slug, nom) VALUES (${s.slug}, ${s.nom})
      ON CONFLICT (slug) DO NOTHING RETURNING id`) as { id: number }[];
    if (rows.length) {
      await q`INSERT INTO configs (tenant_id, version, statut, data, note)
        VALUES (${rows[0].id}, 1, 'publie', ${JSON.stringify(s.config)}::jsonb, 'Configuration de départ (partielle, à compléter par import)')`;
    }
    // Reprise unique de l'historique de l'ancien système, si l'historique du client est vide.
    if (s.historique?.length) {
      const t = (await q`SELECT t.id, (SELECT count(*) FROM historique h WHERE h.tenant_id = t.id)::int AS n
        FROM tenants t WHERE t.slug = ${s.slug}`) as { id: number; n: number }[];
      if (t.length && t[0].n === 0) {
        for (const a of s.historique) {
          await q`INSERT INTO historique (tenant_id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, destinataires)
            VALUES (${t[0].id}, ${a.date_envoi}::timestamptz, ${a.theme ?? null}, ${a.titre}, ${a.url ?? null}, ${a.source ?? null},
                    ${a.score ?? null}, ${a.impact_type ?? null}, ${a.impact_niveau ?? null}, ${a.destinataires ?? []})`;
        }
      }
    }
  }
}

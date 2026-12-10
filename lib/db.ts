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
    client = estNeon(url) ? neon(url) : pgSql(url);
  }
  return client;
}

/** Base Neon (Vercel) : pilote HTTP de Neon. Toute autre base (VPS, développement local) : pilote PostgreSQL classique. */
export const estNeon = (url: string) => {
  try { return /(^|\.)neon\.tech$/i.test(new URL(url).hostname); } catch { return false; }
};

/** PostgreSQL classique (socle du VPS, développement local) : même interface « sql`...` » que Neon. */
function pgSql(url: string): Sql {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require("pg") as typeof import("pg");
  const pool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
  const fn = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? `$${i + 1}` : ""), "");
    return pool.query(text, values as never[]).then((r) => r.rows);
  };
  return fn as unknown as Sql;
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
  // Point 12 : jetons et accès administrateur par client
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS token_hash text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS token_hint text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS token_cree_le timestamptz`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_salt text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_hash text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS routine_url text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS routine_token_enc text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS routine_hint text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS envoi_manuel_le timestamptz`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS envoi_cible jsonb`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS historique_importe boolean NOT NULL DEFAULT false`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_login text`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_mdp_le timestamptz`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS admin_mdp_enc text`;
  await q`UPDATE tenants SET admin_login = slug WHERE admin_hash IS NOT NULL AND admin_login IS NULL`;
  await q`UPDATE tenants t SET historique_importe = true WHERE NOT t.historique_importe AND EXISTS (SELECT 1 FROM historique h WHERE h.tenant_id = t.id)`;
  await q`CREATE UNIQUE INDEX IF NOT EXISTS tenants_token_hash ON tenants (token_hash) WHERE token_hash IS NOT NULL`;
  // Point 10 : retours des lecteurs (un lien court par article et par destinataire)
  await q`CREATE TABLE IF NOT EXISTS avis_liens (
    id text PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    email text,
    titre text NOT NULL,
    url text,
    theme text,
    mode text NOT NULL DEFAULT 'reel',
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE TABLE IF NOT EXISTS avis (
    lien_id text PRIMARY KEY REFERENCES avis_liens(id),
    tenant_id int NOT NULL REFERENCES tenants(id),
    valeur text NOT NULL CHECK (valeur IN ('utile','hors_sujet')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE INDEX IF NOT EXISTS avis_tenant_date ON avis (tenant_id, updated_at DESC)`;
  await q`CREATE TABLE IF NOT EXISTS sessions (
    id text PRIMARY KEY,
    role text NOT NULL CHECK (role IN ('super','client')),
    slug text,
    appareil text,
    souvenir boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
  )`;
  await q`CREATE INDEX IF NOT EXISTS sessions_role_slug ON sessions (role, slug)`;
  // Comptes nommés d'un client, en plus de son accès principal : un identifiant et un mot de passe par personne, droits « modifier » ou « lecture ».
  await q`CREATE TABLE IF NOT EXISTS comptes (
    id serial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    login text NOT NULL,
    nom text,
    droits text NOT NULL DEFAULT 'lecture' CHECK (droits IN ('modifier','lecture')),
    salt text NOT NULL,
    hash text NOT NULL,
    actif boolean NOT NULL DEFAULT true,
    mdp_le timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE UNIQUE INDEX IF NOT EXISTS comptes_login ON comptes (lower(login))`;
  await q`ALTER TABLE sessions ADD COLUMN IF NOT EXISTS compte_id int`;
  // Sessions ouvertes par la porte d'IAMDM : le suivi sert à revérifier le droit (une fois par minute) et à sortir aussi d'IAMDM.
  await q`CREATE TABLE IF NOT EXISTS sessions_iamdm (
    session_id text PRIMARY KEY REFERENCES sessions(id),
    compte_iamdm int NOT NULL,
    nom text NOT NULL,
    suivi text NOT NULL,
    verifie_le timestamptz NOT NULL DEFAULT now()
  )`;

  // Intelligence décisionnelle : signaux multi-sources, dossiers suivis, registre d'actions.
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS sources jsonb`;
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS confirmations int`;
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS dossier_id int`;
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS proximite text`;
  // Planning par destinataire : l'enjeu est archivé avec l'article pour le rattrapage des lecteurs non quotidiens.
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS pour_entreprise text`;
  // Ce que l'intranet d'IAMDM a le droit de lire, par un compte PostgreSQL en lecture seule limité à cette vue
  // (~/plateforme/ajouter-lecture-echo.sh) : les articles réellement envoyés, sans destinataires ni réglages.
  await q`CREATE OR REPLACE VIEW intranet_nouvelles AS
    SELECT t.slug AS client, h.date_envoi, h.theme, h.titre, h.url, h.source, h.score, h.impact_type, h.impact_niveau, h.resume, h.proximite
    FROM historique h JOIN tenants t ON t.id = h.tenant_id
    WHERE t.actif AND cardinality(h.destinataires) > 0`;
  await q`CREATE TABLE IF NOT EXISTS dossiers (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    nom text NOT NULL,
    description text,
    statut text NOT NULL DEFAULT 'ouvert' CHECK (statut IN ('ouvert','clos')),
    etat text,
    echeances jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE UNIQUE INDEX IF NOT EXISTS dossiers_tenant_nom ON dossiers (tenant_id, lower(nom))`;
  await q`CREATE TABLE IF NOT EXISTS dossier_etapes (
    id bigserial PRIMARY KEY,
    dossier_id bigint NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    date date NOT NULL DEFAULT current_date,
    texte text NOT NULL,
    url text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE INDEX IF NOT EXISTS dossier_etapes_dossier ON dossier_etapes (dossier_id, date DESC)`;
  await q`CREATE TABLE IF NOT EXISTS actions (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    titre text NOT NULL,
    detail text,
    responsable text,
    echeance date,
    enjeu text,
    statut text NOT NULL DEFAULT 'ouverte' CHECK (statut IN ('ouverte','faite','ecartee')),
    source_titre text,
    source_url text,
    dossier_id bigint REFERENCES dossiers(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE INDEX IF NOT EXISTS actions_tenant_statut ON actions (tenant_id, statut, created_at DESC)`;

  // Mémoire de collecte (tout ce qui est lu, même non envoyé) et tendances émergentes.
  await q`CREATE TABLE IF NOT EXISTS collecte (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    cle text NOT NULL,
    date timestamptz NOT NULL,
    titre text NOT NULL,
    url text,
    source text,
    extrait text,
    origine text NOT NULL DEFAULT 'flux',
    sujets text[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, cle)
  )`;
  await q`CREATE INDEX IF NOT EXISTS collecte_tenant_date ON collecte (tenant_id, date DESC)`;
  await q`CREATE TABLE IF NOT EXISTS tendances (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    type text NOT NULL,
    nom text NOT NULL,
    recents int NOT NULL,
    habituel numeric NOT NULL DEFAULT 0,
    sources int NOT NULL DEFAULT 0,
    villes jsonb NOT NULL DEFAULT '[]'::jsonb,
    articles jsonb NOT NULL DEFAULT '[]'::jsonb,
    commentaire text,
    detecte_le timestamptz NOT NULL DEFAULT now(),
    emis_le timestamptz
  )`;
  await q`CREATE INDEX IF NOT EXISTS tendances_tenant_date ON tendances (tenant_id, detecte_le DESC)`;

  // Apprentissage automatique : lectures (clics), recherche d'origine d'un résultat, sources apprises, état des flux.
  await q`ALTER TABLE avis_liens ADD COLUMN IF NOT EXISTS source text`;
  await q`ALTER TABLE avis_liens ADD COLUMN IF NOT EXISTS score int`;
  await q`ALTER TABLE avis_liens ADD COLUMN IF NOT EXISTS origine text NOT NULL DEFAULT 'article'`;
  await q`CREATE TABLE IF NOT EXISTS lectures (
    id bigserial PRIMARY KEY,
    lien_id text NOT NULL REFERENCES avis_liens(id) ON DELETE CASCADE,
    tenant_id int NOT NULL REFERENCES tenants(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    suspect boolean NOT NULL DEFAULT false
  )`;
  await q`CREATE INDEX IF NOT EXISTS lectures_tenant_date ON lectures (tenant_id, created_at DESC)`;
  await q`CREATE INDEX IF NOT EXISTS lectures_lien ON lectures (lien_id)`;
  await q`CREATE INDEX IF NOT EXISTS avis_liens_tenant_date ON avis_liens (tenant_id, created_at DESC)`;
  await q`ALTER TABLE collecte ADD COLUMN IF NOT EXISTS recherche text`;
  await q`CREATE TABLE IF NOT EXISTS sources_apprises (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    domaine text NOT NULL,
    url text,
    statut text NOT NULL DEFAULT 'active',
    articles int NOT NULL DEFAULT 0,
    raison text,
    decouverte_le timestamptz NOT NULL DEFAULT now(),
    verifie_le timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, domaine)
  )`;
  await q`CREATE TABLE IF NOT EXISTS etat_flux (
    tenant_id int NOT NULL REFERENCES tenants(id),
    url text NOT NULL,
    echecs int NOT NULL DEFAULT 0,
    derniere_erreur text,
    dernier_ok timestamptz,
    derniere_lecture timestamptz NOT NULL DEFAULT now(),
    pause_jusqu timestamptz,
    PRIMARY KEY (tenant_id, url)
  )`;

  await q`CREATE TABLE IF NOT EXISTS emetteurs_etat (
    tenant_id int NOT NULL REFERENCES tenants(id),
    nom text NOT NULL,
    verifie_le timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, nom)
  )`;

  // Empreinte de la page des organismes sans flux (contrôle sans IA) et mails composés (reprise de l'édition pour un envoi immédiat).
  await q`ALTER TABLE emetteurs_etat ADD COLUMN IF NOT EXISTS empreinte text`;
  await q`ALTER TABLE emetteurs_etat ADD COLUMN IF NOT EXISTS liens text[]`;
  await q`ALTER TABLE emetteurs_etat ADD COLUMN IF NOT EXISTS lu_le timestamptz`;
  await q`CREATE TABLE IF NOT EXISTS compositions (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    email text NOT NULL,
    donnees jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE INDEX IF NOT EXISTS compositions_tenant_date ON compositions (tenant_id, created_at DESC)`;

  // Envoi des mails par le serveur (SMTP) : réglages par client (mot de passe chiffré) et journal des envois.
  await q`CREATE TABLE IF NOT EXISTS envoi_reglages (
    tenant_id int PRIMARY KEY REFERENCES tenants(id),
    reglages jsonb NOT NULL,
    mot_de_passe_enc text,
    maj timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE TABLE IF NOT EXISTS envois (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    a text NOT NULL,
    objet text,
    mode text NOT NULL DEFAULT 'reel',
    statut text NOT NULL CHECK (statut IN ('envoye','echec')),
    message_id text,
    erreur text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await q`CREATE INDEX IF NOT EXISTS envois_tenant_date ON envois (tenant_id, created_at DESC)`;

  // Idées d'amélioration des performances (produit, super-administrateur).
  await q`CREATE TABLE IF NOT EXISTS idees (
    id bigserial PRIMARY KEY,
    titre text NOT NULL,
    detail text,
    origine text NOT NULL DEFAULT 'manuel',
    statut text NOT NULL DEFAULT 'a_etudier',
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await (await import("./idees")).semer().catch((e) => console.error("idees", e));

  // Sources primaires lues sans IA (registre des entreprises, pages surveillées) : ce qui a déjà été vu ou signalé.
  await q`CREATE TABLE IF NOT EXISTS primaires_etat (
    tenant_id int NOT NULL REFERENCES tenants(id),
    cle text NOT NULL,
    valeurs text[] NOT NULL DEFAULT '{}',
    maj timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, cle)
  )`;

  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS themes text[] NOT NULL DEFAULT '{}'`;
  await q`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS paquets text[] NOT NULL DEFAULT '{}'`;

  // Dossiers suivis v2 : enjeu et scénarios (écrits par Echo), position de l'entreprise et priorité (console), dossiers proposés par Echo à valider.
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS enjeu text`;
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS scenarios jsonb NOT NULL DEFAULT '[]'::jsonb`;
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS position text`;
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS position_maj timestamptz`;
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS priorite text NOT NULL DEFAULT 'normale'`;
  await q`ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS origine text NOT NULL DEFAULT 'echo'`;
  // Chiffre clé public d'un article (portail, « Les chiffres à connaître ») : relevé par Echo dans la source, jamais un chiffre interne.
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS chiffre text`;
  await q`ALTER TABLE historique ADD COLUMN IF NOT EXISTS chiffre_libelle text`;
  await q`ALTER TABLE dossiers DROP CONSTRAINT IF EXISTS dossiers_statut_check`;
  await q`ALTER TABLE dossiers ADD CONSTRAINT dossiers_statut_check CHECK (statut IN ('ouvert','clos','propose','refuse'))`;

  // Suggestions de consignes proposées par Echo à partir des retours des lecteurs (acceptées ou ignorées dans la console).
  await q`CREATE TABLE IF NOT EXISTS consigne_suggestions (
    id bigserial PRIMARY KEY,
    tenant_id int NOT NULL REFERENCES tenants(id),
    cle text NOT NULL,
    texte text NOT NULL,
    raison text,
    statut text NOT NULL DEFAULT 'proposee',
    created_at timestamptz NOT NULL DEFAULT now(),
    traite_le timestamptz
  )`;
  await q`CREATE INDEX IF NOT EXISTS consigne_suggestions_tenant ON consigne_suggestions (tenant_id, statut, created_at DESC)`;

  for (const s of SEEDS) {
    const rows = (await q`INSERT INTO tenants (slug, nom) VALUES (${s.slug}, ${s.nom})
      ON CONFLICT (slug) DO NOTHING RETURNING id`) as { id: number }[];
    if (rows.length) {
      await q`INSERT INTO configs (tenant_id, version, statut, data, note)
        VALUES (${rows[0].id}, 1, 'publie', ${JSON.stringify(s.config)}::jsonb, 'Configuration de départ (partielle, à compléter par import)')`;
    }
    // Reprise de l'historique de l'ancien système : une seule fois dans la vie du client.
    // (Un historique vidé depuis la console ne doit jamais être rechargé.)
    if (s.historique?.length) {
      const t = (await q`SELECT t.id, t.historique_importe FROM tenants t WHERE t.slug = ${s.slug}`) as { id: number; historique_importe: boolean }[];
      if (t.length && !t[0].historique_importe) {
        await q`UPDATE tenants SET historique_importe = true WHERE id = ${t[0].id}`;
        const n = ((await q`SELECT count(*)::int AS n FROM historique WHERE tenant_id = ${t[0].id}`) as { n: number }[])[0].n;
        if (n === 0) for (const a of s.historique) {
          await q`INSERT INTO historique (tenant_id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, destinataires)
            VALUES (${t[0].id}, ${a.date_envoi}::timestamptz, ${a.theme ?? null}, ${a.titre}, ${a.url ?? null}, ${a.source ?? null},
                    ${a.score ?? null}, ${a.impact_type ?? null}, ${a.impact_niveau ?? null}, ${a.destinataires ?? []})`;
        }
      }
    }
  }
  // Paquets de veille fournis avec le code : versés une fois dans le brouillon.
  await (await import("./paquets")).appliquerPaquets().catch((e) => console.error("paquets", e));
}

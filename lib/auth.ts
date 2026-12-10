import { BASE } from "./chemin";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomToken, same, sign, verifyPassword } from "./crypto";
import { ensureSchema, sql } from "./db";
import { bloque, clesEssai, type Droits, FENETRE_ESSAIS_MINUTES, ipDuClient, MDP_MIN, normaliser, peutModifier } from "./comptes-regles";

export const COOKIE = "echo_admin";

/** Durées : appareil de confiance (cookie persistant) ou session simple (cookie effacé à la fermeture du navigateur). */
const JOURS_CONFIANCE = 180;
const HEURES_SESSION = 12;

/** super = toi (tous les clients) ; client = un seul client : son accès principal (sans `compte`) ou un compte nommé. */
export type Session =
  | { role: "super"; sid?: string }
  | { role: "client"; slug: string; sid?: string; compte?: number; nom?: string; droits?: Droits };

function superPassword(): string {
  return (process.env.ECHO_ADMIN_PASSWORD || "").trim();
}

export function adminConfigured(): boolean {
  return superPassword().length >= 12;
}

/** Résultat d'une tentative : session ouverte, refus, ou trop d'échecs récents (connexion suspendue un moment). */
export type Tentative = { session: Session } | { refus: "incorrect" | "trop_essais" };

/** Connexion avec limitation des essais (par IP et par identifiant), enregistrés en base pour valoir sur toutes les instances. */
export async function tenterConnexion(candidate: string, identifiant = ""): Promise<Tentative> {
  if (!adminConfigured()) return { refus: "incorrect" };
  await ensureSchema();
  const h = await headers();
  const cles = clesEssai(ipDuClient(h.get("x-forwarded-for"), h.get("x-real-ip")), identifiant);
  const echecs = (await sql()`SELECT cle, count(*)::int AS n FROM login_echecs
    WHERE cle = ANY(${cles}::text[]) AND created_at > now() - make_interval(mins => ${FENETRE_ESSAIS_MINUTES}) GROUP BY cle`) as { cle: string; n: number }[];
  if (bloque(echecs.map((e) => e.n))) return { refus: "trop_essais" };
  const session = await checkPassword(candidate, identifiant);
  if (session) {
    await sql()`DELETE FROM login_echecs WHERE cle = ANY(${cles}::text[])`;
    return { session };
  }
  await sql()`INSERT INTO login_echecs (cle) SELECT unnest(${cles}::text[])`;
  if (Math.random() < 0.05) await sql()`DELETE FROM login_echecs WHERE created_at < now() - interval '1 day'`;
  return { refus: "incorrect" };
}

/**
 * Vérifie un mot de passe. Sans identifiant : super-administrateur seulement.
 * Avec identifiant : l'accès principal du client (identifiant ou slug) puis ses comptes nommés.
 */
export async function checkPassword(candidate: string, identifiant = ""): Promise<Session | null> {
  const pw = candidate.trim();
  const id = identifiant.trim().toLowerCase();
  if (!adminConfigured() || pw.length < MDP_MIN) return null;
  if (same(pw, superPassword())) return { role: "super" };
  // L'identifiant est obligatoire pour un client : un mot de passe n'est jamais essayé sur tous les clients à la fois.
  if (!id) return null;
  await ensureSchema();
  const rows = (await sql()`SELECT slug, admin_salt, admin_hash FROM tenants
    WHERE actif AND admin_hash IS NOT NULL AND (lower(admin_login) = ${id} OR slug = ${id})`) as { slug: string; admin_salt: string; admin_hash: string }[];
  for (const r of rows) if (await verifyPassword(pw, r.admin_salt, r.admin_hash)) return { role: "client", slug: r.slug, droits: "modifier" };
  const comptes = (await sql()`SELECT c.id, c.nom, c.droits, c.salt, c.hash, t.slug FROM comptes c JOIN tenants t ON t.id = c.tenant_id
    WHERE lower(c.login) = ${normaliser(id)} AND c.actif AND t.actif`) as { id: number; nom: string | null; droits: Droits; salt: string; hash: string; slug: string }[];
  for (const c of comptes) if (await verifyPassword(pw, c.salt, c.hash)) return { role: "client", slug: c.slug, compte: c.id, nom: c.nom ?? undefined, droits: c.droits };
  return null;
}

/** Nom lisible de l'appareil, d'après le navigateur (aucune empreinte, aucune IP conservée). */
export function nomAppareil(ua: string): string {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Appareil";
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navigateur";
  return `${nav} sur ${os}`;
}

/** Ouvre une session : une ligne en base (révocable) + un cookie signé qui ne contient que son identifiant. */
export async function setSession(s: Session, souvenir = true) {
  await ensureSchema();
  const sid = randomToken(18);
  const ua = (await headers()).get("user-agent") || "";
  const ms = souvenir ? JOURS_CONFIANCE * 864e5 : HEURES_SESSION * 36e5;
  const slug = s.role === "client" ? s.slug : null;
  const compte = s.role === "client" ? s.compte ?? null : null;
  await sql()`INSERT INTO sessions (id, role, slug, compte_id, appareil, souvenir, expires_at)
    VALUES (${sid}, ${s.role}, ${slug}, ${compte}, ${nomAppareil(ua).slice(0, 80)}, ${souvenir}, ${new Date(Date.now() + ms).toISOString()})`;
  const p = `v2:${sid}`;
  (await cookies()).set(COOKIE, `${p}.${sign(p)}`, {
    httpOnly: true, secure: true, sameSite: "lax", path: BASE || "/",
    ...(souvenir ? { maxAge: JOURS_CONFIANCE * 86400 } : {}),
  });
}

export async function clearSession() {
  const s = await getSession();
  if (s?.sid) await sql()`UPDATE sessions SET revoked_at = now() WHERE id = ${s.sid}`;
  (await cookies()).delete({ name: COOKIE, path: BASE || "/" });
}

/** Révoque toutes les sessions d'un client (suspension, « Déconnecter ses appareils »), comptes nommés compris. */
export async function revokeAll(role: "super" | "client", slug: string | null, sauf?: string) {
  await ensureSchema();
  if (role === "super") await sql()`UPDATE sessions SET revoked_at = now() WHERE role = 'super' AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
  else await sql()`UPDATE sessions SET revoked_at = now() WHERE role = 'client' AND slug = ${slug} AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
}

/** Révoque les sessions de l'accès principal d'un client seulement (changement ou retrait de son mot de passe). */
export async function revokePrincipal(slug: string, sauf?: string) {
  await ensureSchema();
  await sql()`UPDATE sessions SET revoked_at = now() WHERE role = 'client' AND slug = ${slug} AND compte_id IS NULL AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
}

/** Révoque les sessions d'un compte nommé (nouveau mot de passe, suspension, suppression du compte). */
export async function revokeCompte(compteId: number, sauf?: string) {
  await ensureSchema();
  await sql()`UPDATE sessions SET revoked_at = now() WHERE compte_id = ${compteId} AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
}

export async function getSession(): Promise<Session | null> {
  if (!adminConfigured()) return null;
  const v = (await cookies()).get(COOKIE)?.value || "";
  const i = v.lastIndexOf(".");
  if (i < 0) return null;
  const p = v.slice(0, i);
  if (!same(v.slice(i + 1), sign(p))) return null;

  // Nouveau format : session en base, révocable, avec date d'expiration.
  if (p.startsWith("v2:")) {
    await ensureSchema();
    const sid = p.slice(3);
    // Le compte est relu à chaque fois : des droits changés ou un compte suspendu s'appliquent tout de suite.
    const rows = (await sql()`SELECT s.role, s.slug, s.last_seen, s.compte_id, c.nom, c.droits,
        (s.role = 'super'
          OR (s.compte_id IS NULL AND EXISTS (SELECT 1 FROM tenants t WHERE t.slug = s.slug AND t.actif AND t.admin_hash IS NOT NULL))
          OR (s.compte_id IS NOT NULL AND c.actif AND EXISTS (SELECT 1 FROM tenants t WHERE t.id = c.tenant_id AND t.slug = s.slug AND t.actif))) AS ok
      FROM sessions s LEFT JOIN comptes c ON c.id = s.compte_id
      WHERE s.id = ${sid} AND s.revoked_at IS NULL AND s.expires_at > now()`) as { role: string; slug: string | null; last_seen: string; compte_id: number | null; nom: string | null; droits: Droits | null; ok: boolean }[];
    const r = rows[0];
    if (!r || !r.ok) return null;
    if (Date.now() - new Date(r.last_seen).getTime() > 36e5) await sql()`UPDATE sessions SET last_seen = now() WHERE id = ${sid}`;
    if (r.role === "super") return { role: "super", sid };
    return r.compte_id
      ? { role: "client", slug: r.slug!, sid, compte: r.compte_id, nom: r.nom ?? undefined, droits: r.droits ?? "lecture" }
      : { role: "client", slug: r.slug!, sid, droits: "modifier" };
  }

  // Ancien format (avant le 22 novembre au soir) : accepté jusqu'à son expiration, puis remplacé à la connexion suivante.
  if (p === "super:") return { role: "super" };
  if (p.startsWith("client:")) {
    const slug = p.slice(7);
    const rows = (await sql()`SELECT 1 FROM tenants WHERE slug = ${slug} AND actif AND admin_hash IS NOT NULL`) as unknown[];
    return rows.length ? { role: "client", slug, droits: "modifier" } : null;
  }
  return null;
}

export type Appareil = { id: string; appareil: string | null; souvenir: boolean; created_at: string; last_seen: string; expires_at: string };

/** Appareils connectés au même compte que la session courante. */
export async function appareils(s: Session): Promise<Appareil[]> {
  await ensureSchema();
  const slug = s.role === "client" ? s.slug : null;
  const compte = s.role === "client" ? s.compte ?? null : null;
  return (await sql()`SELECT id, appareil, souvenir, created_at, last_seen, expires_at FROM sessions
    WHERE role = ${s.role} AND (${slug}::text IS NULL OR slug = ${slug})
      AND (${s.role} = 'super' OR compte_id IS NOT DISTINCT FROM ${compte}::int)
      AND revoked_at IS NULL AND expires_at > now()
    ORDER BY last_seen DESC`) as Appareil[];
}

export async function requireAdmin(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireSuper() {
  const s = await requireAdmin();
  if (s.role !== "super") redirect("/admin");
  return s;
}

/** Accès à l'espace d'un client : le super-administrateur partout, un administrateur client chez lui seulement. */
export async function requireTenantAccess(slug: string): Promise<Session> {
  const s = await requireAdmin();
  if (s.role === "client" && s.slug !== slug) redirect(`/admin/${s.slug}`);
  return s;
}

/** Écriture dans l'espace d'un client : refusée aux comptes en consultation seule (contrôle côté serveur, pour chaque action). */
export async function requireEcriture(slug: string): Promise<Session> {
  const s = await requireTenantAccess(slug);
  if (!peutModifier(s)) redirect(`/admin/${slug}?lecture=refus`);
  return s;
}

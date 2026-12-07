import { BASE } from "./chemin";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomToken, same, sign, verifyPassword } from "./crypto";
import { ensureSchema, sql } from "./db";

export const COOKIE = "echo_admin";

/** Durées : appareil de confiance (cookie persistant) ou session simple (cookie effacé à la fermeture du navigateur). */
const JOURS_CONFIANCE = 180;
const HEURES_SESSION = 12;

/** super = toi (tous les clients) ; client = administrateur d'un seul client. */
export type Session = { role: "super"; sid?: string } | { role: "client"; slug: string; sid?: string };

function superPassword(): string {
  return (process.env.ECHO_ADMIN_PASSWORD || "").trim();
}

export function adminConfigured(): boolean {
  return superPassword().length >= 12;
}

/** Vérifie un mot de passe : super-administrateur, sinon accès d'un client. */
export async function checkPassword(candidate: string, identifiant = ""): Promise<Session | null> {
  const pw = candidate.trim();
  const id = identifiant.trim().toLowerCase();
  if (!adminConfigured() || pw.length < 12) return null;
  if (same(pw, superPassword())) return { role: "super" };
  await ensureSchema();
  // Avec un identifiant : seul le compte de ce client est essayé. Sans : tous (compatibilité avec les accès donnés avant les identifiants).
  const rows = (await sql()`SELECT slug, admin_salt, admin_hash FROM tenants
    WHERE actif AND admin_hash IS NOT NULL AND (${id} = '' OR lower(admin_login) = ${id} OR slug = ${id})`) as { slug: string; admin_salt: string; admin_hash: string }[];
  for (const r of rows) if (verifyPassword(pw, r.admin_salt, r.admin_hash)) return { role: "client", slug: r.slug };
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
  await sql()`INSERT INTO sessions (id, role, slug, appareil, souvenir, expires_at)
    VALUES (${sid}, ${s.role}, ${slug}, ${nomAppareil(ua).slice(0, 80)}, ${souvenir}, ${new Date(Date.now() + ms).toISOString()})`;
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

/** Révoque toutes les sessions d'un compte (changement ou retrait de mot de passe, suspension). */
export async function revokeAll(role: "super" | "client", slug: string | null, sauf?: string) {
  await ensureSchema();
  if (role === "super") await sql()`UPDATE sessions SET revoked_at = now() WHERE role = 'super' AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
  else await sql()`UPDATE sessions SET revoked_at = now() WHERE role = 'client' AND slug = ${slug} AND revoked_at IS NULL AND id <> ${sauf ?? ""}`;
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
    const rows = (await sql()`SELECT s.role, s.slug, s.last_seen,
        (s.role = 'super' OR EXISTS (SELECT 1 FROM tenants t WHERE t.slug = s.slug AND t.actif AND t.admin_hash IS NOT NULL)) AS ok
      FROM sessions s WHERE s.id = ${sid} AND s.revoked_at IS NULL AND s.expires_at > now()`) as { role: string; slug: string | null; last_seen: string; ok: boolean }[];
    const r = rows[0];
    if (!r || !r.ok) return null;
    if (Date.now() - new Date(r.last_seen).getTime() > 36e5) await sql()`UPDATE sessions SET last_seen = now() WHERE id = ${sid}`;
    return r.role === "super" ? { role: "super", sid } : { role: "client", slug: r.slug!, sid };
  }

  // Ancien format (avant le 22 novembre au soir) : accepté jusqu'à son expiration, puis remplacé à la connexion suivante.
  if (p === "super:") return { role: "super" };
  if (p.startsWith("client:")) {
    const slug = p.slice(7);
    const rows = (await sql()`SELECT 1 FROM tenants WHERE slug = ${slug} AND actif AND admin_hash IS NOT NULL`) as unknown[];
    return rows.length ? { role: "client", slug } : null;
  }
  return null;
}

export type Appareil = { id: string; appareil: string | null; souvenir: boolean; created_at: string; last_seen: string; expires_at: string };

/** Appareils connectés au même compte que la session courante. */
export async function appareils(s: Session): Promise<Appareil[]> {
  await ensureSchema();
  const slug = s.role === "client" ? s.slug : null;
  return (await sql()`SELECT id, appareil, souvenir, created_at, last_seen, expires_at FROM sessions
    WHERE role = ${s.role} AND (${slug}::text IS NULL OR slug = ${slug})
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

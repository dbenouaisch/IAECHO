import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { same, sign, verifyPassword } from "./crypto";
import { ensureSchema, sql } from "./db";

export const COOKIE = "echo_admin";

/** super = toi (tous les clients) ; client = administrateur d'un seul client. */
export type Session = { role: "super" } | { role: "client"; slug: string };

function superPassword(): string {
  return (process.env.ECHO_ADMIN_PASSWORD || "").trim();
}

export function adminConfigured(): boolean {
  return superPassword().length >= 12;
}

/** Vérifie un mot de passe : super-administrateur, sinon accès d'un client. */
export async function checkPassword(candidate: string): Promise<Session | null> {
  const pw = candidate.trim();
  if (!adminConfigured() || pw.length < 12) return null;
  if (same(pw, superPassword())) return { role: "super" };
  await ensureSchema();
  const rows = (await sql()`SELECT slug, admin_salt, admin_hash FROM tenants
    WHERE actif AND admin_hash IS NOT NULL`) as { slug: string; admin_salt: string; admin_hash: string }[];
  for (const r of rows) if (verifyPassword(pw, r.admin_salt, r.admin_hash)) return { role: "client", slug: r.slug };
  return null;
}

const payload = (s: Session) => (s.role === "super" ? "super:" : `client:${s.slug}`);

export async function setSession(s: Session) {
  const p = payload(s);
  (await cookies()).set(COOKIE, `${p}.${sign(p)}`, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  if (!adminConfigured()) return null;
  const v = (await cookies()).get(COOKIE)?.value || "";
  const i = v.lastIndexOf(".");
  if (i < 0) return null;
  const p = v.slice(0, i);
  if (!same(v.slice(i + 1), sign(p))) return null;
  if (p === "super:") return { role: "super" };
  if (p.startsWith("client:")) {
    const slug = p.slice(7);
    const rows = (await sql()`SELECT 1 FROM tenants WHERE slug = ${slug} AND actif AND admin_hash IS NOT NULL`) as unknown[];
    return rows.length ? { role: "client", slug } : null;
  }
  return null;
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

import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const COOKIE = "echo_admin";

function password(): string {
  return (process.env.ECHO_ADMIN_PASSWORD || "").trim();
}

export function adminConfigured(): boolean {
  return password().length >= 12;
}

/** Valeur de session : empreinte du mot de passe (change si le mot de passe change). */
function sessionValue(): string {
  return createHash("sha256").update(`echo-admin:${password()}`).digest("hex");
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(candidate: string): boolean {
  return adminConfigured() && same(candidate.trim(), password());
}

export async function setSession() {
  (await cookies()).set(COOKIE, sessionValue(), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value || "";
  return same(v, sessionValue());
}

export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/login");
}

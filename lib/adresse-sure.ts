/**
 * Garde-fou contre la lecture d'adresses internes (SSRF) : appelé avant chaque requête sortante et à chaque redirection.
 * Refuse les noms internes (sans point, localhost, .local, .internal…, dont les noms de conteneurs Docker)
 * et toute adresse IP privée, réservée ou locale, y compris quand un nom de domaine public y mène.
 */
import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns/promises";

const interdites = new BlockList();
for (const [r, n] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) interdites.addSubnet(r, n, "ipv4");
for (const [r, n] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001:db8::", 32],
  ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) interdites.addSubnet(r, n, "ipv6");

/** Adresse IP privée, réservée ou locale (v4 ou v6). Une valeur qui n'est pas une IP est considérée interne. */
export function ipInterne(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return interdites.check(ip, "ipv4");
  if (v === 6) return interdites.check(ip, "ipv6");
  return true;
}

/** Nom d'hôte refusé sans même le résoudre. */
export function nomInterne(hote: string): boolean {
  const h = hote.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(h)) return ipInterne(h);
  if (!h.includes(".")) return true; // localhost, postgres, echo-app…
  return /(^|\.)(localhost|local|internal|intranet|lan|home\.arpa)$/.test(h);
}

/** Vérifie protocole, nom et adresses IP réelles (résolution DNS). Renvoie l'URL ou la raison du refus. */
export async function verifierAdresse(u: URL): Promise<{ ok: true } | { ok: false; raison: string }> {
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, raison: "protocole refusé" };
  if (u.username || u.password) return { ok: false, raison: "identifiants dans l'adresse refusés" };
  const h = u.hostname.replace(/^\[|\]$/g, "");
  if (nomInterne(h)) return { ok: false, raison: "adresse interne refusée" };
  if (isIP(h)) return { ok: true };
  let ips: { address: string }[];
  try { ips = await lookup(h, { all: true, verbatim: true }); } catch { return { ok: false, raison: "nom de domaine introuvable" }; }
  if (!ips.length || ips.some((x) => ipInterne(x.address))) return { ok: false, raison: "adresse interne refusée" };
  return { ok: true };
}

/**
 * Préfixe d'adresse d'Echo. Vide sur Vercel ; « /echo » sur le VPS partagé (le Caddy du socle envoie /echo et /echo/* vers echo-app
 * sans retirer le préfixe). Fixé à la construction : NEXT_PUBLIC_BASE_PATH (argument de construction Docker).
 * Next préfixe lui-même Link, redirect et les actions serveur ; pas les <a> bruts, les cookies ni les adresses écrites à la main : utiliser chemin().
 */
export const BASE = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");

export const chemin = (p: string) => `${BASE}${p.startsWith("/") ? p : `/${p}`}`;

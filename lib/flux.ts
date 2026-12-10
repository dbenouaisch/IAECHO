/**
 * Lecture côté serveur des flux RSS/Atom et des pages d'articles.
 * Respecte robots.txt, limite la taille et la durée, refuse les adresses internes.
 */

// Signature présentée aux sites lus : l'adresse publique de ce serveur (ECHO_PUBLIC_URL sur le VPS).
import { nomInterne, verifierAdresse } from "./adresse-sure";

const UA = `EchoVeille/1.0 (+${(process.env.ECHO_PUBLIC_URL || "https://echo-agent-eta.vercel.app").replace(/\/$/, "")})`;
const MAX_OCTETS = 2_500_000;
const DELAI_MS = 9000;
const MAX_REDIRECTIONS = 5;

export type ArticleFlux = { titre: string; url: string; date: string | null; extrait: string };

function adresseAutorisee(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (nomInterne(u.hostname)) return null;
  return u;
}

async function lire(url: URL, accept: string): Promise<{ ok: boolean; status: number; texte: string; type: string }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), DELAI_MS);
  try {
    // Redirections suivies une par une : chaque étape est revérifiée (une adresse publique ne peut pas renvoyer vers le réseau interne).
    let cible = url;
    let r: Response;
    for (let etape = 0; ; etape++) {
      const v = await verifierAdresse(cible);
      if (!v.ok) throw new Error(`Adresse non autorisée (${v.raison})`);
      r = await fetch(cible, { headers: { "user-agent": UA, accept }, redirect: "manual", signal: ctl.signal });
      const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!loc) break;
      if (etape >= MAX_REDIRECTIONS) throw new Error("Trop de redirections");
      await r.body?.cancel();
      cible = new URL(loc, cible);
    }
    const type = r.headers.get("content-type") || "";
    const reader = r.body?.getReader();
    let recu = 0;
    const parts: Uint8Array[] = [];
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        recu += value.length;
        parts.push(value);
        if (recu > MAX_OCTETS) { await reader.cancel(); break; }
      }
    }
    const buf = new Uint8Array(recu);
    let o = 0;
    for (const p of parts) { buf.set(p.subarray(0, Math.min(p.length, recu - o)), o); o += p.length; if (o >= recu) break; }
    // Jeu de caractères : en-tête HTTP, sinon déclaration du document (<?xml encoding="ISO-8859-1"?> ou <meta charset>).
    const tete = new TextDecoder("latin1").decode(buf.subarray(0, 2048));
    const charset = (/charset=([\w-]+)/i.exec(type)?.[1] ?? /<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(tete)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(tete)?.[1])?.toLowerCase();
    let texte: string;
    try { texte = new TextDecoder(charset || "utf-8").decode(buf); } catch { texte = new TextDecoder("utf-8").decode(buf); }
    return { ok: r.ok, status: r.status, texte, type };
  } finally {
    clearTimeout(t);
  }
}

/** robots.txt : règles « User-agent: * » (et EchoVeille). Mis en cache par origine pendant l'appel. */
async function robotsAutorise(u: URL, cache: Map<string, string[] | null>): Promise<boolean> {
  const origine = u.origin;
  if (!cache.has(origine)) {
    let interdits: string[] | null = null;
    try {
      const r = await lire(new URL("/robots.txt", origine), "text/plain");
      if (r.ok) {
        interdits = [];
        let actif = false;
        let dansGroupe = false;
        for (const ligne of r.texte.split(/\r?\n/)) {
          const l = ligne.replace(/#.*/, "").trim();
          const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(l);
          if (!m) continue;
          const [, cle, val] = m;
          if (cle.toLowerCase() === "user-agent") {
            if (!dansGroupe) actif = false;
            dansGroupe = true;
            if (val === "*" || /echoveille/i.test(val)) actif = true;
          } else {
            dansGroupe = false;
            if (actif && cle.toLowerCase() === "disallow" && val) interdits.push(val);
          }
        }
      }
    } catch { interdits = null; }
    cache.set(origine, interdits);
  }
  const regles = cache.get(origine);
  if (!regles) return true;
  const chemin = u.pathname + u.search;
  return !regles.some((p) => {
    const motif = p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp("^" + (motif.endsWith("\\$") ? motif.slice(0, -2) + "$" : motif)).test(chemin);
  });
}

const entites: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", hellip: "…", ndash: "–", mdash: "—" };
function decoder(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => entites[n.toLowerCase()] ?? m);
}
const sansBalises = (s: string) => decoder(decoder(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function balise(bloc: string, ...noms: string[]): string | null {
  for (const n of noms) {
    const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i").exec(bloc);
    if (m && m[1].trim()) return m[1];
  }
  return null;
}

function dateIso(s: string | null): string | null {
  if (!s) return null;
  const d = new Date(decoder(s).trim());
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function analyserFlux(xml: string, base: string): ArticleFlux[] {
  const blocs = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocs.map((b) => {
    let lien = balise(b, "link");
    if (!lien || !/^\s*(https?:|<!\[CDATA\[)/.test(lien)) {
      const href = /<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i.exec(b) || /<link[^>]*href=["']([^"']+)["']/i.exec(b);
      lien = href ? href[1] : lien;
    }
    let url = lien ? decoder(lien).trim() : "";
    try { url = new URL(url, base).toString(); } catch { /* garde tel quel */ }
    return {
      titre: sansBalises(balise(b, "title") || "").slice(0, 300),
      url,
      date: dateIso(balise(b, "pubDate", "dc:date", "published", "updated")),
      extrait: sansBalises(balise(b, "description", "summary", "content:encoded", "content") || "").slice(0, 400),
    };
  }).filter((a) => a.titre && a.url);
}

export type ResultatFlux = { url: string; statut: "ok" | "illisible" | "robots" | "refuse"; erreur?: string; articles: ArticleFlux[]; ignores_anciens: number };

export async function lireFlux(urls: string[], depuis: Date | null): Promise<ResultatFlux[]> {
  const robots = new Map<string, string[] | null>();
  return Promise.all(urls.map(async (raw): Promise<ResultatFlux> => {
    const u = adresseAutorisee(raw);
    if (!u) return { url: raw, statut: "refuse", erreur: "Adresse non autorisée", articles: [], ignores_anciens: 0 };
    if (!(await robotsAutorise(u, robots))) return { url: raw, statut: "robots", erreur: "Lecture interdite par robots.txt", articles: [], ignores_anciens: 0 };
    try {
      const r = await lire(u, "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5");
      if (!r.ok) return { url: raw, statut: "illisible", erreur: `HTTP ${r.status}`, articles: [], ignores_anciens: 0 };
      const tous = analyserFlux(r.texte, u.toString());
      if (!tous.length) return { url: raw, statut: "illisible", erreur: "Aucun article reconnu (pas un flux RSS/Atom ?)", articles: [], ignores_anciens: 0 };
      const garde = depuis ? tous.filter((a) => !a.date || new Date(a.date) >= depuis) : tous;
      return { url: raw, statut: "ok", articles: garde.slice(0, 40), ignores_anciens: tous.length - garde.length };
    } catch (e) {
      return { url: raw, statut: "illisible", erreur: (e as Error).name === "AbortError" ? "Délai dépassé" : String((e as Error).message).slice(0, 200), articles: [], ignores_anciens: 0 };
    }
  }));
}

function meta(html: string, ...cles: string[]): string | null {
  for (const c of cles) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${c}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${c}["']`, "i");
    const m = re1.exec(html) || re2.exec(html);
    if (m && m[1].trim()) return decoder(m[1]).trim();
  }
  return null;
}

export type Page = { url: string; statut: "ok" | "illisible" | "robots" | "refuse"; erreur?: string; titre?: string; date?: string | null; source?: string | null; description?: string | null; extrait?: string };

export async function lirePages(urls: string[]): Promise<Page[]> {
  const robots = new Map<string, string[] | null>();
  return Promise.all(urls.map(async (raw): Promise<Page> => {
    const u = adresseAutorisee(raw);
    if (!u) return { url: raw, statut: "refuse", erreur: "Adresse non autorisée" };
    if (!(await robotsAutorise(u, robots))) return { url: raw, statut: "robots", erreur: "Lecture interdite par robots.txt" };
    try {
      const r = await lire(u, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5");
      if (!r.ok) return { url: raw, statut: "illisible", erreur: `HTTP ${r.status}` };
      const html = r.texte;
      const ld = /"datePublished"\s*:\s*"([^"]+)"/.exec(html)?.[1] ?? null;
      const time = /<time[^>]+datetime=["']([^"']+)["']/i.exec(html)?.[1] ?? null;
      const date = dateIso(meta(html, "article:published_time", "og:article:published_time", "datePublished", "pubdate", "date", "DC.date.issued", "dcterms.created")) ?? dateIso(ld) ?? dateIso(meta(html, "article:modified_time", "og:updated_time")) ?? dateIso(time);
      const corps = (/<article[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html)
        .replace(/<(script|style|nav|header|footer|aside|form|noscript)[\s\S]*?<\/\1>/gi, " ");
      const paragraphes = (corps.match(/<p[\s>][\s\S]*?<\/p>/gi) || []).map(sansBalises).filter((p) => p.length > 60);
      return {
        url: raw,
        statut: "ok",
        titre: (meta(html, "og:title", "twitter:title") ?? sansBalises(balise(html, "title") || "")).slice(0, 300),
        date,
        source: meta(html, "og:site_name") ?? u.hostname.replace(/^www\./, ""),
        description: meta(html, "og:description", "description", "twitter:description")?.slice(0, 500) ?? null,
        extrait: paragraphes.join(" ").slice(0, 1500),
      };
    } catch (e) {
      return { url: raw, statut: "illisible", erreur: (e as Error).name === "AbortError" ? "Délai dépassé" : String((e as Error).message).slice(0, 200) };
    }
  }));
}

/**
 * Cherche le flux RSS/Atom d'un site (balise <link rel="alternate"> de la page d'accueil, puis adresses usuelles),
 * en respectant robots.txt. Renvoie l'adresse d'un flux lisible avec au moins un article des 30 derniers jours.
 */
export async function decouvrirFlux(domaine: string): Promise<{ url: string | null; raison: string }> {
  const base = adresseAutorisee(`https://${domaine}/`);
  if (!base) return { url: null, raison: "adresse non autorisée" };
  const robots = new Map<string, string[] | null>();
  if (!(await robotsAutorise(base, robots))) return { url: null, raison: "robots.txt interdit la lecture" };
  const candidats: string[] = [];
  try {
    const r = await lire(base, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5");
    if (r.ok) {
      for (const m of r.texte.matchAll(/<link[^>]+>/gi)) {
        const tag = m[0];
        if (!/rel=["']?alternate/i.test(tag) || !/(rss|atom)\+xml/i.test(tag)) continue;
        const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
        if (href) try { candidats.push(new URL(decoder(href), base).toString()); } catch { /* adresse invalide */ }
      }
    }
  } catch { /* page d'accueil illisible : on tente les adresses usuelles */ }
  for (const c of ["/feed/", "/rss.xml", "/feed", "/rss", "/actualites/feed/"]) candidats.push(new URL(c, base).toString());
  const vus = new Set<string>();
  const depuis = new Date(Date.now() - 30 * 864e5);
  for (const c of candidats) {
    if (vus.has(c) || vus.size >= 4) continue;
    vus.add(c);
    const [res] = await lireFlux([c], depuis);
    if (res.statut === "robots") return { url: null, raison: "robots.txt interdit la lecture du flux" };
    if (res.statut === "ok" && res.articles.length) return { url: c, raison: `${res.articles.length} articles récents` };
  }
  return { url: null, raison: "aucun flux lisible trouvé" };
}

/** Lecture d'une API JSON publique (mêmes garde-fous que les pages : adresse, robots.txt, taille, délai). */
export async function lireJson(raw: string): Promise<{ statut: "ok" | "illisible" | "robots" | "refuse"; erreur?: string; data?: unknown }> {
  const u = adresseAutorisee(raw);
  if (!u) return { statut: "refuse", erreur: "Adresse non autorisée" };
  if (!(await robotsAutorise(u, new Map()))) return { statut: "robots", erreur: "Lecture interdite par robots.txt" };
  try {
    const r = await lire(u, "application/json");
    if (!r.ok) return { statut: "illisible", erreur: `HTTP ${r.status}` };
    return { statut: "ok", data: JSON.parse(r.texte) };
  } catch (e) {
    return { statut: "illisible", erreur: (e as Error).name === "AbortError" ? "Délai dépassé" : String((e as Error).message).slice(0, 200) };
  }
}

export type LiensPage = { url: string; statut: "ok" | "illisible" | "robots" | "refuse"; erreur?: string; liens: { titre: string; url: string }[] };

/**
 * Liens « article » d'une page (page d'accueil ou page d'actualités d'un organisme) : liens du même site dont le texte
 * ressemble à un titre. Sert à repérer, sans IA, ce qui est nouveau sur un site qui n'a pas de flux.
 */
export async function lireLiens(raw: string): Promise<LiensPage> {
  const u = adresseAutorisee(raw);
  if (!u) return { url: raw, statut: "refuse", erreur: "Adresse non autorisée", liens: [] };
  if (!(await robotsAutorise(u, new Map()))) return { url: raw, statut: "robots", erreur: "Lecture interdite par robots.txt", liens: [] };
  try {
    const r = await lire(u, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5");
    if (!r.ok) return { url: raw, statut: "illisible", erreur: `HTTP ${r.status}`, liens: [] };
    const hote = u.hostname.replace(/^www\./, "");
    const corps = r.texte.replace(/<(script|style|noscript|header|footer|nav)[\s\S]*?<\/\1>/gi, " ");
    const vus = new Set<string>();
    const liens: { titre: string; url: string }[] = [];
    for (const m of corps.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      let href: string;
      try { href = new URL(decoder(m[1]), u).toString().split("#")[0]; } catch { continue; }
      const h = (() => { try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return ""; } })();
      if (!h || !(h === hote || h.endsWith("." + hote) || hote.endsWith("." + h))) continue;
      const titre = sansBalises(m[2]).slice(0, 250);
      if (titre.length < 25 || titre.split(" ").length < 4 || vus.has(href)) continue;
      vus.add(href);
      liens.push({ titre, url: href });
      if (liens.length >= 120) break;
    }
    return { url: raw, statut: "ok", liens };
  } catch (e) {
    return { url: raw, statut: "illisible", erreur: (e as Error).name === "AbortError" ? "Délai dépassé" : String((e as Error).message).slice(0, 200), liens: [] };
  }
}

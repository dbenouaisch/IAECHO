import { sql } from "./db";
import type { Cfg } from "./config";
import { publicBase } from "./avis";

/**
 * Lectures : chaque lien d'article du bulletin passe par Echo, qui note l'ouverture puis renvoie vers l'article.
 * Les ouvertures automatiques (antivirus de messagerie, aperçus) sont marquées « suspectes » et ignorées.
 */
const ROBOTS = /bot|crawl|spider|preview|scan|proofpoint|mimecast|barracuda|safelinks|messagelabs|symantec|trendmicro|curl|wget|python|java\/|go-http|okhttp|headless|phantom|facebookexternalhit|slackbot|whatsapp|telegram|discord|linkedin|googleimageproxy|bingpreview/i;
export const FENETRE_LECTURES = 45;
const MIN_RECUS = 8; // articles reçus sur un thème avant d'en déduire quoi que ce soit
const MIN_OUVERTURES_LECTEUR = 3; // un lecteur qui n'ouvre jamais rien lit peut-être dans le mail : on ne déduit rien de lui

export async function lireEtRediriger(id: string, ua: string): Promise<string> {
  const q = sql();
  const r = (await q`SELECT id, tenant_id, email, url, created_at FROM avis_liens WHERE id = ${id}`) as { id: string; tenant_id: number; email: string | null; url: string | null; created_at: string }[];
  const l = r[0];
  if (!l) return publicBase();
  const cible = l.url && /^https?:\/\//i.test(l.url) ? l.url : publicBase();
  try {
    const age = (Date.now() - new Date(l.created_at).getTime()) / 1000;
    let suspect = !ua || ROBOTS.test(ua) || age < 15;
    if (!suspect && l.email) {
      // Rafale : plusieurs liens du même lecteur ouverts en moins d'une minute = un robot qui parcourt le mail.
      const rafale = (await q`SELECT count(*)::int AS n FROM lectures x JOIN avis_liens y ON y.id = x.lien_id
        WHERE x.tenant_id = ${l.tenant_id} AND y.email = ${l.email} AND x.lien_id <> ${id} AND x.created_at > now() - interval '60 seconds'`) as { n: number }[];
      if (rafale[0].n >= 3) {
        suspect = true;
        await q`UPDATE lectures x SET suspect = true FROM avis_liens y WHERE y.id = x.lien_id AND x.tenant_id = ${l.tenant_id} AND y.email = ${l.email} AND x.created_at > now() - interval '60 seconds'`;
      }
    }
    await q`INSERT INTO lectures (lien_id, tenant_id, suspect) VALUES (${id}, ${l.tenant_id}, ${suspect})`;
  } catch (e) { console.error("lecture", e); }
  return cible;
}

type Ligne = { email: string; theme: string | null; source: string | null; score: number | null; origine: string; lu: boolean };
async function lignes(tenantId: number, jours = FENETRE_LECTURES): Promise<Ligne[]> {
  return (await sql()`SELECT lower(l.email) AS email, l.theme, l.source, l.score, l.origine,
      EXISTS (SELECT 1 FROM lectures x WHERE x.lien_id = l.id AND NOT x.suspect) AS lu
    FROM avis_liens l WHERE l.tenant_id = ${tenantId} AND l.mode = 'reel' AND l.email IS NOT NULL AND l.email <> 'console'
      AND l.created_at > now() - make_interval(days => ${jours}) AND l.created_at < now() - interval '1 day'`) as Ligne[];
}

type Compte = { recus: number; ouverts: number };
const taux = (c: Compte) => (c.recus ? c.ouverts / c.recus : 0);
const pct = (x: number) => Math.round(x * 100);

export type ProfilLecteur = {
  email: string; recus: number; ouverts: number; taux: number; exploitable: boolean;
  themes: { nom: string; recus: number; ouverts: number; taux: number; ajustement: -1 | 0 | 1 }[];
  sources: { nom: string; recus: number; ouverts: number; taux: number; ajustement: -1 | 0 | 1 }[];
};

/** Profil de lecture de chaque destinataire : ce qu'il ouvre, par thème et par source, et l'ajustement qui en découle pour son mail à lui. */
export async function profils(tenantId: number): Promise<ProfilLecteur[]> {
  const ls = (await lignes(tenantId)).filter((x) => x.origine === "article");
  const parLecteur = new Map<string, Ligne[]>();
  for (const l of ls) parLecteur.set(l.email, [...(parLecteur.get(l.email) ?? []), l]);
  const out: ProfilLecteur[] = [];
  for (const [email, xs] of parLecteur) {
    const total = { recus: xs.length, ouverts: xs.filter((x) => x.lu).length };
    const moyen = taux(total);
    const exploitable = total.ouverts >= MIN_OUVERTURES_LECTEUR;
    const grouper = (cle: (l: Ligne) => string | null) => {
      const m = new Map<string, Compte>();
      for (const x of xs) { const k = cle(x); if (!k) continue; const c = m.get(k) ?? { recus: 0, ouverts: 0 }; c.recus++; if (x.lu) c.ouverts++; m.set(k, c); }
      return [...m.entries()].map(([nom, c]) => {
        let ajustement: -1 | 0 | 1 = 0;
        if (exploitable && c.recus >= MIN_RECUS) {
          if (c.ouverts === 0 || taux(c) < moyen / 3) ajustement = -1;
          else if (c.ouverts >= 3 && taux(c) >= 2 * moyen) ajustement = 1;
        }
        return { nom, ...c, taux: pct(taux(c)), ajustement };
      }).sort((a, b) => b.recus - a.recus);
    };
    out.push({ email, ...total, taux: pct(moyen), exploitable, themes: grouper((x) => x.theme), sources: grouper((x) => x.source) });
  }
  return out.sort((a, b) => b.recus - a.recus);
}

export type Seuil = { theme: string; base: number; seuil: number; raison: string; detail: Record<string, Compte> };

/**
 * Seuil de note appris par thème : si les articles notés au seuil ne sont presque jamais ouverts alors que les mieux notés le sont,
 * le seuil monte d'un point ; s'ils sont ouverts autant que les mieux notés, il baisse d'un point. Toujours à ±1 du réglage.
 */
export async function seuils(tenantId: number, cfg: Cfg): Promise<Seuil[]> {
  const base = Math.min(5, Math.max(1, Number(cfg?.analyse?.score_min ?? 3) || 3));
  const ls = (await lignes(tenantId, 60)).filter((x) => x.origine === "article" && x.theme && x.score);
  const lecteursActifs = new Set<string>();
  const parEmail = new Map<string, number>();
  for (const x of ls) if (x.lu) parEmail.set(x.email, (parEmail.get(x.email) ?? 0) + 1);
  for (const [e, n] of parEmail) if (n >= MIN_OUVERTURES_LECTEUR) lecteursActifs.add(e);
  const utiles = ls.filter((x) => lecteursActifs.has(x.email));
  const themes = [...new Set(((cfg?.themes ?? []) as Cfg[]).filter((t) => t.actif !== false).map((t) => String(t.nom)))];
  return themes.map((theme) => {
    const xs = utiles.filter((x) => x.theme === theme);
    const c = (f: (s: number) => boolean): Compte => { const y = xs.filter((x) => f(x.score!)); return { recus: y.length, ouverts: y.filter((x) => x.lu).length }; };
    const auSeuil = c((s) => s === base), dessous = c((s) => s === base - 1), dessus = c((s) => s > base);
    const detail = { [`note ${base - 1}`]: dessous, [`note ${base}`]: auSeuil, [`note ${base + 1} et plus`]: dessus };
    if (auSeuil.recus < 12 || dessus.recus < 8 || taux(dessus) === 0) return { theme, base, seuil: base, raison: "pas encore assez de lectures pour ajuster", detail };
    if (taux(auSeuil) < taux(dessus) / 2 && base < 5) return { theme, base, seuil: base + 1, raison: `les articles notés ${base} sont ouverts ${pct(taux(auSeuil))} % du temps contre ${pct(taux(dessus))} % pour les mieux notés`, detail };
    if (taux(auSeuil) >= taux(dessus) && base > 2 && !(dessous.recus >= 12 && taux(dessous) < taux(dessus) / 2)) return { theme, base, seuil: base - 1, raison: `les articles notés ${base} sont ouverts autant que les mieux notés (${pct(taux(auSeuil))} %)`, detail };
    return { theme, base, seuil: base, raison: "les lectures confirment le réglage", detail };
  });
}

export async function resume(tenantId: number) {
  const r = (await sql()`SELECT count(*)::int AS liens, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM lectures x WHERE x.lien_id = l.id AND NOT x.suspect))::int AS lus,
      (SELECT count(*)::int FROM lectures x WHERE x.tenant_id = ${tenantId} AND x.suspect AND x.created_at > now() - make_interval(days => ${FENETRE_LECTURES})) AS suspects
    FROM avis_liens l WHERE l.tenant_id = ${tenantId} AND l.mode = 'reel' AND l.created_at > now() - make_interval(days => ${FENETRE_LECTURES})`) as { liens: number; lus: number; suspects: number }[];
  return r[0];
}

import { createHash } from "node:crypto";
import { sql } from "./db";
import type { Cfg } from "./config";
import { aVerifier, couverture, marquerVerifies } from "./couverture";
import { lireLiens } from "./flux";
import { memoriser } from "./emergence";

/**
 * Contrôle des organismes sans flux par empreinte de page, sans IA.
 * Le serveur lit la page de l'organisme (son champ « site », page d'accueil ou page d'actualités) et compare la liste de ses liens
 * d'articles à celle du dernier passage :
 * - inchangée : l'organisme est marqué vérifié, aucune recherche web n'est nécessaire ;
 * - nouveaux liens : ils sont rendus à Claude comme candidats, l'organisme est marqué vérifié ;
 * - première lecture, page illisible ou sans liens exploitables : Claude fait la recherche web ciblée comme avant.
 */
const PAR_APPEL = 10;

export type Verif = { nom: string; site: string; statut: "inchange" | "nouveautes" | "a_chercher" | "reporte"; raison: string; nouveaux?: { titre: string; url: string }[] };

const adresse = (site: string) => (/^https?:\/\//i.test(site) ? site : `https://${site.replace(/^\/+/, "")}`);

export async function verifierOrganismes(tenantId: number, cfg: Cfg): Promise<Verif[]> {
  const max = Number(cfg?.collecte?.couverture_max) || 4;
  // Le contrôle par empreinte ne coûte rien : on en contrôle davantage que le budget de recherches ciblées.
  const liste = aVerifier(await couverture(tenantId, cfg), Math.max(max, PAR_APPEL)).filter((x) => x.site).slice(0, PAR_APPEL);
  if (!liste.length) return [];
  const etats = new Map(((await sql()`SELECT nom, empreinte, liens FROM emetteurs_etat WHERE tenant_id = ${tenantId}`) as { nom: string; empreinte: string | null; liens: string[] | null }[]).map((x) => [x.nom.toLowerCase(), x]));
  const res = await Promise.all(liste.map(async (o): Promise<Verif> => {
    const r = await Promise.race([lireLiens(adresse(o.site)), new Promise<null>((ok) => setTimeout(() => ok(null), 15000))]);
    if (!r || r.statut !== "ok") return { nom: o.nom, site: o.site, statut: "a_chercher", raison: r ? `page ${r.statut}${r.erreur ? ` (${r.erreur})` : ""}` : "délai dépassé" };
    if (r.liens.length < 3) return { nom: o.nom, site: o.site, statut: "a_chercher", raison: "page sans liste d'articles exploitable" };
    const urls = r.liens.map((l) => l.url);
    const empreinte = createHash("sha1").update([...urls].sort().join("\n")).digest("hex");
    const avant = etats.get(o.nom.toLowerCase());
    await sql()`INSERT INTO emetteurs_etat (tenant_id, nom, verifie_le, empreinte, liens, lu_le) VALUES (${tenantId}, ${o.nom.slice(0, 120)}, ${avant?.empreinte ? new Date().toISOString() : "epoch"}::timestamptz, ${empreinte}, ${urls}::text[], now())
      ON CONFLICT (tenant_id, nom) DO UPDATE SET empreinte = EXCLUDED.empreinte, liens = EXCLUDED.liens, lu_le = now()`;
    if (!avant?.empreinte) return { nom: o.nom, site: o.site, statut: "a_chercher", raison: "première lecture : empreinte enregistrée, recherche web ciblée cette fois-ci" };
    await marquerVerifies(tenantId, [o.nom]);
    if (avant.empreinte === empreinte) return { nom: o.nom, site: o.site, statut: "inchange", raison: "aucun nouveau lien depuis le dernier passage" };
    const connus = new Set(avant.liens ?? []);
    const nouveaux = r.liens.filter((l) => !connus.has(l.url)).slice(0, 8);
    if (!nouveaux.length) return { nom: o.nom, site: o.site, statut: "inchange", raison: "liens réordonnés, rien de nouveau" };
    await memoriser(tenantId, "page", nouveaux.map((l) => ({ titre: l.titre, url: l.url, source: o.nom })));
    return { nom: o.nom, site: o.site, statut: "nouveautes", raison: `${nouveaux.length} nouveau(x) lien(s)`, nouveaux };
  }));
  // Le budget de recherches ciblées ne change pas : au-delà de couverture_max, un organisme à chercher attend une prochaine édition.
  let budget = max;
  return res.map((v) => (v.statut !== "a_chercher" ? v : budget-- > 0 ? v : { ...v, statut: "reporte" as const, raison: `${v.raison} ; recherche reportée (budget de ${max} par édition)` }));
}

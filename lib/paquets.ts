import { sql } from "./db";
import { completerVeille, type Complement } from "./completer";
import veilleIdealAudition from "@/seed/ideal-audition-veille.json";
import primairesIdealAudition from "@/seed/ideal-audition-primaires.json";

/**
 * Paquets de veille : compléments (organismes, sources) fournis avec le code pour un client, comme les fichiers seed.
 * Chaque paquet est versé une seule fois dans le brouillon du client, qui reste à publier dans la console.
 */
const PAQUETS: { slug: string; paquet: Complement & { id: string; note?: string } }[] = [
  { slug: "ideal-audition", paquet: veilleIdealAudition as Complement & { id: string; note?: string } },
  { slug: "ideal-audition", paquet: primairesIdealAudition as Complement & { id: string; note?: string } },
];

export async function appliquerPaquets(): Promise<void> {
  const q = sql();
  for (const { slug, paquet } of PAQUETS) {
    const t = (await q`UPDATE tenants SET paquets = array_append(paquets, ${paquet.id}) WHERE slug = ${slug} AND NOT (${paquet.id} = ANY(paquets)) RETURNING id`) as { id: number }[];
    if (!t.length) continue;
    try { await completerVeille(t[0].id, paquet, paquet.note); }
    catch (e) { console.error("paquet", paquet.id, e); await q`UPDATE tenants SET paquets = array_remove(paquets, ${paquet.id}) WHERE id = ${t[0].id}`; }
  }
}

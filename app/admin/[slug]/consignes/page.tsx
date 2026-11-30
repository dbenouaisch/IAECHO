import Link from "next/link";
import { tenantBySlug, working } from "@/lib/config";
import { controles, listes } from "@/lib/references";
import { effets, ETAPES, FICHES, GENERIQUE, historiques, MODELES, qualite, renvois, suggestionsOuvertes, titreDe } from "@/lib/consignes";
import { accepterSuggestion, ignorerSuggestion, saveConsignes } from "../../actions";
import Editeur, { type Carte } from "./Editeur";

export const dynamic = "force-dynamic";

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });

export default async function Consignes({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; ajout?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const cfg = v?.data ?? {};
  const c: Record<string, string> = cfg.consignes ?? {};
  const [histo, eff, sugg] = await Promise.all([historiques(t.id), effets(t.id).catch(() => null), suggestionsOuvertes(t.id).catch(() => [])]);

  const concurrents = listes(cfg).concurrents.map((x) => x.nom);
  // Toutes les fiches connues (même vides), puis les consignes personnalisées ; dans l'ordre du parcours.
  const cles = [...Object.keys(FICHES), ...Object.keys(c).filter((k) => !(k in FICHES))];
  const cartes: Carte[] = cles.map((k) => {
    const f = FICHES[k] ?? { ...GENERIQUE, titre: titreDe(k, cfg) };
    const val = typeof c[k] === "string" ? c[k] : "";
    return {
      cle: k, titre: f.titre, etape: f.etape, essentielle: !!f.essentielle, perso: !(k in FICHES), valeur: val, exemple: f.exemple,
      aide: { quand: f.quand, effet: f.effet, conseil: f.conseil }, qualite: qualite(k, val, concurrents), historique: histo[k] ?? [],
      effet: k === "criteres_pertinence" ? eff : undefined,
    };
  }).sort((a, b) => a.etape - b.etape);
  const ecarts = controles(cfg).filter((e) => e.lien === "entreprise");

  const suggestions = (sugg.length > 0 || ecarts.length > 0) ? (
    <section className="cs-sugg" aria-labelledby="sugg-t">
      <div className="cs-sugg-h">
        <span className="cs-sugg-ico" aria-hidden="true">✦</span>
        <div>
          <h2 id="sugg-t">{sugg.length ? `Echo vous suggère ${sugg.length > 1 ? `${sugg.length} améliorations` : "une amélioration"}` : "À compléter"}</h2>
          <p className="muted">{sugg.length ? "Tirées des retours de vos lecteurs. Acceptée, la phrase s'ajoute à la consigne dans le brouillon ; rien ne change sans vous." : "Les consignes renvoient à des listes encore vides."}</p>
        </div>
      </div>
      <ul>
        {sugg.map((s) => (
          <li key={s.id}>
            <div className="cs-sugg-c">
              <span className="cs-sugg-m">{titreDe(s.cle, cfg)}{s.raison ? ` · ${s.raison}` : ""} · {dateFr(s.created_at)}</span>
              <span className="cs-sugg-t">Ajouter : <mark>« {s.texte} »</mark></span>
            </div>
            <div className="cs-sugg-a">
              <form action={accepterSuggestion}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={s.id} /><button className="btn s p" type="submit">Ajouter</button></form>
              <form action={ignorerSuggestion}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={s.id} /><button className="btn s" type="submit">Ignorer</button></form>
            </div>
          </li>
        ))}
        {ecarts.map((e, i) => (
          <li key={`e${i}`}>
            <div className="cs-sugg-c"><span className="cs-sugg-m">Dossier d&apos;entreprise</span><span className="cs-sugg-t">{e.libelle}. {e.detail}</span></div>
            <div className="cs-sugg-a"><Link className="btn s" href={`/admin/${slug}/entreprise`}>Compléter</Link></div>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <Editeur
      key={`${v?.version ?? 0}-${v?.created_at ?? ""}`}
      action={saveConsignes}
      slug={slug}
      etapes={ETAPES}
      cartes={cartes}
      renvois={renvois(cfg)}
      concurrents={concurrents}
      modeles={MODELES}
      suggestions={suggestions}
      ajout={sp.ajout}
      ok={!!sp.ok}
    />
  );
}

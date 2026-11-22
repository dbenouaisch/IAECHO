import { tenantBySlug, working } from "@/lib/config";
import { saveConsignes } from "../../actions";

export const dynamic = "force-dynamic";

const LIBELLES: Record<string, string> = {
  contexte_entreprise: "Contexte de l'entreprise",
  criteres_pertinence: "Critères de pertinence",
  essentiel_du_jour: "Consigne de « L'essentiel du jour »",
  recap_semaine: "Consigne du récap de la semaine",
  analyse_article: "Consigne d'analyse d'un article",
  recherche_web: "Consigne de recherche web",
};

export default async function Consignes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const c: Record<string, string> = v?.data?.consignes ?? {};
  return (
    <form action={saveConsignes} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Consignes à Claude</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>Ce sont elles qui font la qualité de la veille. Pour un nouveau client, réécrivez au moins le contexte et les critères. Videz un champ pour supprimer la consigne.</p>
      {Object.entries(c).map(([k, val]) => (
        <section key={k} className="card">
          <label htmlFor={`c_${k}`} style={{ fontSize: 15 }}>{LIBELLES[k] ?? k}</label>
          <textarea id={`c_${k}`} name={`c_${k}`} defaultValue={val} style={{ minHeight: 140 }} />
        </section>
      ))}
      <section className="card">
        <h2>Ajouter une consigne</h2>
        <div className="grid" style={{ marginTop: 12 }}><div><label htmlFor="nouvelle_cle">Nom (ex. ton_redaction)</label><input id="nouvelle_cle" name="nouvelle_cle" type="text" /></div></div>
        <div style={{ marginTop: 12 }}><label htmlFor="nouvelle_valeur">Texte</label><textarea id="nouvelle_valeur" name="nouvelle_valeur" /></div>
      </section>
      <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
    </form>
  );
}

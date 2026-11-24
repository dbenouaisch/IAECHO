import Link from "next/link";
import { tenantBySlug, working } from "@/lib/config";
import { controles, resoudreTexte } from "@/lib/references";
import { saveConsignes } from "../../actions";

export const dynamic = "force-dynamic";

type Fiche = { titre: string; quand: string; effet: string; conseil: string; exemple?: string; essentielle?: boolean };

const FICHES: Record<string, Fiche> = {
  contexte_entreprise: {
    titre: "Contexte de l'entreprise", essentielle: true,
    quand: "Lue par Claude avant d'analyser chaque article.",
    effet: "Donne le point de vue : c'est à travers lui que Claude juge l'impact (« Enjeu pour l'entreprise ») et propose une action. Sans contexte, l'analyse reste générale et le bulletin perd sa valeur.",
    conseil: "Dites qui vous êtes, votre taille, vos marchés, vos concurrents, vos projets du moment et ce qui vous ferait réagir.",
    exemple: "Réseau de 90 centres de santé spécialisés, en croissance par ouvertures. Concurrents : deux leaders nationaux et les enseignes généralistes qui se diversifient. Sujets sensibles : remboursement, recrutement, vente en ligne.",
  },
  criteres_pertinence: {
    titre: "Critères de pertinence", essentielle: true,
    quand: "Appliquée à la notation de 1 à 5 de chaque article.",
    effet: "Décide ce qui passe le seuil de la note minimale et ce qui est écarté. C'est le réglage le plus direct sur la longueur et la qualité du bulletin.",
    conseil: "Donnez des exemples de ce qui mérite un 5 (change une décision) et de ce qui ne mérite qu'un 1 ou 2 (communiqué produit sans portée, article généraliste).",
    exemple: "5 : décret, décision de remboursement, mouvement d'un concurrent direct en Île-de-France. 2 : lancement produit sans nouveauté clinique. 1 : conseil santé grand public.",
  },
  essentiel_du_jour: {
    titre: "Consigne de « L'essentiel du jour »",
    quand: "Utilisée pour rédiger le bloc en tête de mail, après la sélection des articles.",
    effet: "Fixe le ton et la forme des 3 à 5 points que lisent en priorité les dirigeants : angle, longueur, mention des échéances.",
    conseil: "Précisez le lecteur visé (direction, associés), la longueur d'un point et s'il faut toujours terminer par l'action attendue.",
    exemple: "Pour la direction : un point par sujet, 25 mots max, le plus important d'abord, toujours finir par la décision ou l'échéance.",
  },
  recap_semaine: {
    titre: "Consigne du récap de la semaine",
    quand: "Le jour du récap seulement (réglages › Planning), à partir de l'historique de la semaine.",
    effet: "Définit le contenu de « La semaine en bref » : tendances de fond et échéances datées.",
    conseil: "Demandez 2 à 4 tendances et une liste d'échéances « date : événement ». Indiquez si vous voulez un regard prospectif.",
  },
  analyse_article: {
    titre: "Consigne d'analyse d'un article",
    quand: "Pour chaque article retenu, au moment du résumé, de l'impact et de l'action.",
    effet: "Change la façon de résumer (longueur, vocabulaire), de qualifier l'impact (opportunité, info, risque) et de formuler l'action suggérée.",
    conseil: "Précisez le style (factuel, sans jargon), les comparaisons attendues (avec vos concurrents) et ce qu'est une bonne action suggérée pour vous.",
  },
  recherche_web: {
    titre: "Consigne de recherche web",
    quand: "Pour les thèmes sans flux RSS, au moment de formuler les recherches.",
    effet: "Oriente les requêtes : sources à privilégier ou à éviter, pays, langue, période. Variables : {periode} et {thème}.",
    conseil: "Nommez les sources de confiance et celles à ignorer (sites commerciaux, contenus sponsorisés).",
  },
};

const GENERIQUE: Fiche = {
  titre: "Consigne personnalisée",
  quand: "Appliquée à l'analyse et à la rédaction de chaque édition.",
  effet: "Toute consigne ajoutée ici s'impose à Claude en plus des précédentes : ton, sujets à suivre de près, formulations à éviter…",
  conseil: "Une consigne par sujet, formulée à l'impératif.",
};

export default async function Consignes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const c: Record<string, string> = v?.data?.consignes ?? {};
  // Consignes essentielles d'abord, même vides, puis les autres dans l'ordre existant.
  const cles = [...Object.keys(FICHES).filter((k) => FICHES[k].essentielle || k in c), ...Object.keys(c).filter((k) => !(k in FICHES))];
  const ecarts = controles(v?.data ?? {}).filter((e) => e.lien !== "themes");
  const manquantes = cles.filter((k) => FICHES[k]?.essentielle && !c[k]?.trim());

  return (
    <form action={saveConsignes} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Consignes à Claude</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>Les consignes sont le « briefing » que Claude relit à chaque édition. Elles font la différence entre une revue de presse et une veille utile à votre métier. Chaque fiche explique quand la consigne sert et ce qu&apos;elle change dans le mail. Videz un champ pour supprimer la consigne.</p>
      <section className="card renvois">
        <h2 style={{ margin: 0 }}>Renvois au dossier d&apos;entreprise</h2>
        <p className="muted" style={{ margin: "4px 0 10px" }}>Ne recopiez pas vos listes dans les consignes : écrivez le renvoi, Echo le remplace par la liste à jour à chaque édition. Modifiez la liste une seule fois, dans le <Link href={`/admin/${slug}/entreprise`}>dossier d&apos;entreprise</Link>.</p>
        <dl className="renvois-dl">{(["concurrents", "fournisseurs", "partenaires", "implantations"] as const).map((k) => {
          const val = resoudreTexte(`{${k}}`, v?.data ?? {});
          return <div key={k}><dt><code>{`{${k}}`}</code></dt><dd className={val.startsWith("(non") ? "muted" : ""}>{val.length > 220 ? `${val.slice(0, 220)}…` : val}</dd></div>;
        })}</dl>
        {ecarts.length > 0 && <div className="banner warn" style={{ marginTop: 10 }}><strong>À corriger :</strong><ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{ecarts.map((e, i) => <li key={i}>{e.libelle}. {e.detail}</li>)}</ul></div>}
      </section>
      {manquantes.length > 0 && <section className="banner ko">Consigne{manquantes.length > 1 ? "s" : ""} essentielle{manquantes.length > 1 ? "s" : ""} manquante{manquantes.length > 1 ? "s" : ""} : {manquantes.map((k) => FICHES[k].titre).join(", ")}. Sans elles, Echo analyse sans connaître votre entreprise.</section>}

      {cles.map((k) => {
        const f = FICHES[k] ?? { ...GENERIQUE, titre: k.replace(/_/g, " ") };
        const val = c[k] ?? "";
        return (
          <section key={k} className="card consigne">
            <div className="consigne-tete">
              <label htmlFor={`c_${k}`} style={{ fontSize: 16, margin: 0 }}>{f.titre}{f.essentielle && <span className="tag warn" style={{ marginLeft: 8 }}>essentielle</span>}</label>
              <span className="muted" style={{ fontSize: 13 }}>{val.trim().split(/\s+/).filter(Boolean).length} mots</span>
            </div>
            <div className="consigne-grille">
              <textarea id={`c_${k}`} name={`c_${k}`} defaultValue={val} style={{ minHeight: 160 }} placeholder={f.exemple ? `Exemple : ${f.exemple}` : undefined} />
              <aside className="consigne-impact">
                <div><strong>Quand</strong><p>{f.quand}</p></div>
                <div><strong>Ce que ça change</strong><p>{f.effet}</p></div>
                <div><strong>Conseil</strong><p>{f.conseil}</p></div>
              </aside>
            </div>
          </section>
        );
      })}

      <section className="card">
        <h2>Ajouter une consigne</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>Pour un besoin que les fiches ci-dessus ne couvrent pas : ton de rédaction, sujets à surveiller de près, mentions à éviter…</p>
        <div className="grid" style={{ marginTop: 12 }}><div><label htmlFor="nouvelle_cle">Nom court</label><input id="nouvelle_cle" name="nouvelle_cle" type="text" placeholder="ton_redaction" /><div className="hint">Lettres, chiffres et tirets bas.</div></div></div>
        <div style={{ marginTop: 12 }}><label htmlFor="nouvelle_valeur">Texte de la consigne</label><textarea id="nouvelle_valeur" name="nouvelle_valeur" placeholder="Exemple : Écris sans anglicisme, tutoie le lecteur, et signale toujours quand un concurrent direct est cité." /></div>
      </section>
      <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Publiez ensuite le brouillon pour que les éditions en tiennent compte.</span></div>
    </form>
  );
}

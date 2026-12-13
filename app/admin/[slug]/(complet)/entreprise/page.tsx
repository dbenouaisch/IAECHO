import { tenantBySlug, working } from "@/lib/config";
import { importerImplantations, saveEntreprise } from "../../../actions";
import TableauEditable, { type Colonne } from "../../../TableauEditable";
import { dossier } from "@/lib/entreprise";
import CarteImplantations from "../../../CarteImplantations";

export const dynamic = "force-dynamic";

type Imp = { nom: string; adresse?: string; cp?: string; ville?: string };
type Cle = "implantations" | "concurrents" | "fournisseurs" | "partenaires" | "chiffres_cles" | "projets" | "calendrier" | "emetteurs" | "pages";

/** Les tableaux du dossier, tous construits pareil : titre, compteur, aide, tableau triable et modifiable. Générique pour tout client. */
const SECTIONS: { cle: Cle; ico: string; titre: string; ligne: string; aide: string; renvoi?: string; tri?: string; colonnes: Colonne[] }[] = [
  { cle: "implantations", ico: "📍", titre: "Implantations", ligne: "implantation", tri: "cp", renvoi: "implantations",
    aide: "Vos sites. Claude rapproche chaque signal local (ouverture d'un concurrent, décision régionale) du site le plus proche.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "26%", placeholder: "Site du centre-ville" }, { cle: "adresse", libelle: "Adresse", largeur: "34%", placeholder: "12 rue de la Gare" }, { cle: "cp", libelle: "Code postal", largeur: "120px", placeholder: "75001", demi: true }, { cle: "ville", libelle: "Ville", placeholder: "Paris", demi: true }] },
  { cle: "concurrents", ico: "⚔️", titre: "Concurrents", ligne: "concurrent", renvoi: "concurrents",
    aide: "Claude qualifie tout mouvement de ces acteurs et le compare à votre offre. Un thème peut s'y relier (Thèmes › « Compléter automatiquement »). « Terme de recherche » sert quand le nom seul est ambigu.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "24%", placeholder: "Concurrent A" }, { cle: "recherche", libelle: "Terme de recherche", largeur: "22%", placeholder: "Si le nom est ambigu", demi: true }, { cle: "menace", libelle: "Menace", largeur: "120px", placeholder: "Forte", options: ["Forte", "Moyenne", "Faible"], demi: true }, { cle: "note", libelle: "Ce qu'il faut savoir", placeholder: "Positionnement, zones fortes, actualité" }] },
  { cle: "fournisseurs", ico: "🏭", titre: "Fournisseurs et marques", ligne: "fournisseur", renvoi: "fournisseurs",
    aide: "Fabricants, marques distribuées, centrales. Un mouvement chez eux (produit, prix, rachat) vous concerne directement.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "26%", placeholder: "Fournisseur A" }, { cle: "type", libelle: "Type", largeur: "20%", placeholder: "Marque", options: ["Marque", "Fabricant", "Centrale d'achat", "Prestataire", "Autre"], demi: true }, { cle: "importance", libelle: "Importance", largeur: "140px", placeholder: "Principal", options: ["Principal", "Secondaire", "Occasionnel"], demi: true }, { cle: "note", libelle: "Note", placeholder: "Part des ventes, accord en cours…" }] },
  { cle: "partenaires", ico: "🤝", titre: "Partenaires", ligne: "partenaire", renvoi: "partenaires",
    aide: "Assureurs, réseaux, financeurs, plateformes dont vous dépendez. Un changement de leurs règles touche vos ventes.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "26%", placeholder: "Partenaire A" }, { cle: "type", libelle: "Type", largeur: "22%", placeholder: "Réseau de soins", options: ["Assurance maladie", "Complémentaire santé", "Réseau de soins", "Tiers payant", "Financement", "Label", "Plateforme", "Autre"], demi: true }, { cle: "lien", libelle: "Nature du lien", largeur: "20%", placeholder: "Convention", options: ["Convention", "Référencement", "Tiers payant", "Affiché sur le site", "Autre"], demi: true }, { cle: "note", libelle: "Note", placeholder: "Depuis quand, conditions…" }] },
  { cle: "chiffres_cles", ico: "📊", titre: "Chiffres clés", ligne: "chiffre",
    aide: "Ce qui permet à Claude de chiffrer un enjeu en euros ou en patients. Un ordre de grandeur suffit ; une fourchette si c'est sensible.",
    colonnes: [{ cle: "indicateur", libelle: "Indicateur", requis: true, largeur: "38%", placeholder: "Part des ventes en offre réglementée" }, { cle: "valeur", libelle: "Valeur", largeur: "18%", placeholder: "40 %", demi: true }, { cle: "precision", libelle: "Période ou précision", placeholder: "2025, estimation", demi: true }] },
  { cle: "projets", ico: "🧭", titre: "Projets et priorités", ligne: "projet",
    aide: "Ce que la direction a en tête ces prochains mois. Un signal lié à un projet en cours monte en priorité.",
    colonnes: [{ cle: "projet", libelle: "Projet", requis: true, largeur: "32%", placeholder: "Ouverture à Lyon" }, { cle: "echeance", libelle: "Échéance", type: "date", largeur: "160px", demi: true }, { cle: "responsable", libelle: "Responsable", largeur: "18%", placeholder: "Direction", demi: true }, { cle: "detail", libelle: "Détail", placeholder: "Budget, étape en cours…" }] },
  { cle: "calendrier", ico: "📅", titre: "Calendrier à surveiller", ligne: "échéance", tri: "date",
    aide: "Vos dates à ne pas manquer. Les dossiers suivis ajoutent les leurs automatiquement.",
    colonnes: [{ cle: "date", libelle: "Date", type: "date", requis: true, largeur: "170px" }, { cle: "libelle", libelle: "Événement", requis: true, placeholder: "Entrée en vigueur d'une nouvelle règle" }] },
  { cle: "emetteurs", ico: "🏛️", titre: "Organismes à surveiller", ligne: "organisme", tri: "categorie",
    aide: "Ceux qui produisent les règles et les prises de position de votre secteur : autorités, administrations, syndicats, financeurs. Echo vérifie que chacun a été consulté récemment (7 jours si l'importance est haute, 30 jours sinon) et lance une recherche ciblée sur ceux restés silencieux.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "40%", placeholder: "Autorité de santé" }, { cle: "site", libelle: "Site", largeur: "22%", placeholder: "exemple.gouv.fr", demi: true }, { cle: "categorie", libelle: "Catégorie", largeur: "18%", placeholder: "Autorité", options: ["Législation", "Assurance maladie", "Autorité", "Syndicat", "Rapports publics", "Complémentaires", "Europe", "Entreprise", "Patients", "Presse", "Autre"], demi: true }, { cle: "importance", libelle: "Importance", largeur: "130px", placeholder: "Normale", options: ["Haute", "Normale"], demi: true }] },
  { cle: "pages", ico: "🔎", titre: "Pages surveillées", ligne: "page", tri: "type",
    aide: "Pages lues chaque matin par le serveur, sans recherche web : page d'offres ou d'actualités d'un concurrent, dossier législatif d'une assemblée, page d'une autorité sans flux. Echo compare leurs liens au passage précédent et signale les nouveaux. Le premier passage sert de point de départ.",
    colonnes: [{ cle: "nom", libelle: "Nom", requis: true, largeur: "30%", placeholder: "Offres du concurrent A" }, { cle: "url", libelle: "Adresse", requis: true, largeur: "44%", placeholder: "https://www.exemple.fr/actualites" }, { cle: "type", libelle: "Type", placeholder: "Concurrent", options: ["Concurrent", "Dossier législatif", "Autorité", "Fournisseur", "Autre"], demi: true }] },
];

export default async function Entreprise({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const e = v?.data?.entreprise ?? {};
  const imp: Imp[] = e.implantations ?? [];
  const nDepts = new Set(imp.map((x) => (x.cp ?? "").slice(0, 2)).filter((k) => /^\d{2}$/.test(k))).size;
  const d = dossier(e);

  return (
    <form action={saveEntreprise} className="reg">
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Dossier d&apos;entreprise</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>La connaissance que Claude confronte à chaque article : où vous êtes, qui vous concurrence, ce qui compte pour vous. C&apos;est ce qui transforme « Amplifon ouvre à Boulogne » en « à 1 km de votre centre de Boulogne-Billancourt ». Plus ce dossier est précis, plus les enjeux et les actions sont justes.</p>

      <div className="reg-grid">
        <div className="reg-main">
          {SECTIONS.map((sec) => {
            const lignes = d[sec.cle];
            return (
              <section key={sec.cle} className="card sec" id={sec.cle}>
                <header className="sec-h"><span className="sec-ico" aria-hidden="true">{sec.ico}</span><div>
                  <h2>{sec.titre}<span className={`compte${lignes.length ? "" : " vide"}`}>{lignes.length}</span></h2>
                  <p className="muted">{sec.aide}{sec.renvoi && <> Renvoi dans les consignes : <code>{`{${sec.renvoi}}`}</code>.</>}</p>
                </div></header>
                {sec.cle === "implantations" && imp.length > 0 && <CarteImplantations implantations={imp} accent={v?.data?.identite?.couleur_accent || undefined} />}
                <TableauEditable name={sec.cle} libelleLigne={sec.ligne} triInitial={sec.tri} colonnes={sec.colonnes} initial={lignes} />
                {sec.cle === "implantations" && !imp.length && <div className="row"><button className="btn s" type="submit" formAction={importerImplantations} formNoValidate>Importer la liste fournie au démarrage</button></div>}
              </section>
            );
          })}
        </div>

        <aside className="reg-side">
          <div className="card resume">
            <div className="resume-t">Ce que Claude saura</div>
            <ul>
              <li><strong>{imp.length}</strong> implantation{imp.length > 1 ? "s" : ""}{nDepts ? ` dans ${nDepts} département${nDepts > 1 ? "s" : ""}` : ""} : repère les signaux locaux.</li>
              <li><strong>{d.concurrents.length}</strong> concurrent{d.concurrents.length > 1 ? "s" : ""} nommé{d.concurrents.length > 1 ? "s" : ""} : suit leurs mouvements.</li>
              <li><strong>{d.fournisseurs.length}</strong> fournisseur{d.fournisseurs.length > 1 ? "s" : ""} et <strong>{d.partenaires.length}</strong> partenaire{d.partenaires.length > 1 ? "s" : ""} : suit ce qui vous touche en amont.</li>
              <li>{d.chiffres_cles.length ? <><strong>{d.chiffres_cles.length}</strong> chiffre{d.chiffres_cles.length > 1 ? "s" : ""} clé{d.chiffres_cles.length > 1 ? "s" : ""} : enjeux chiffrés.</> : <span style={{ color: "var(--warn)" }}>Pas de chiffres clés : enjeux qualitatifs seulement.</span>}</li>
              <li>{d.projets.length ? <><strong>{d.projets.length}</strong> projet{d.projets.length > 1 ? "s" : ""} : priorise les signaux liés.</> : <span style={{ color: "var(--warn)" }}>Pas de projets renseignés.</span>}</li>
              <li><strong>{d.calendrier.length}</strong> échéance{d.calendrier.length > 1 ? "s" : ""} au calendrier.</li>
            </ul>
            <button className="btn p" type="submit" style={{ width: "100%" }}>Enregistrer dans le brouillon</button>
            <div className="hint" style={{ textAlign: "center" }}>Puis « Publier » dans la barre du haut.</div>
          </div>
        </aside>
      </div>
      <div className="row savebar monly"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Puis « Publier » dans la barre du haut.</span></div>
    </form>
  );
}

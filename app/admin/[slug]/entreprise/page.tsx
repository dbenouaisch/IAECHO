import { tenantBySlug, working } from "@/lib/config";
import { importerImplantations, saveEntreprise } from "../../actions";
import TableauEditable from "../../TableauEditable";
import CarteImplantations from "../../CarteImplantations";

export const dynamic = "force-dynamic";

type Imp = { nom: string; adresse?: string; cp?: string; ville?: string };

export default async function Entreprise({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const e = v?.data?.entreprise ?? {};
  const imp: Imp[] = e.implantations ?? [];
  const nDepts = new Set(imp.map((x) => (x.cp ?? "").slice(0, 2)).filter((k) => /^\d{2}$/.test(k))).size;
  const T = (k: string, v: unknown) => (typeof v === "string" ? v : "");

  return (
    <form action={saveEntreprise} className="reg">
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Dossier d&apos;entreprise</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>La connaissance que Claude confronte à chaque article : où vous êtes, qui vous concurrence, ce qui compte pour vous. C&apos;est ce qui transforme « Amplifon ouvre à Boulogne » en « à 1 km de votre centre de Boulogne-Billancourt ». Plus ce dossier est précis, plus les enjeux et les actions sont justes.</p>

      <div className="reg-grid">
        <div className="reg-main">
          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📍</span><div><h2>Implantations</h2><p className="muted">{imp.length} site{imp.length > 1 ? "s" : ""}. Cliquez sur un en-tête pour trier, dans une cellule pour modifier. Claude signale tout signal proche d&apos;un site (ouverture d&apos;un concurrent, décision locale).</p></div></header>
            {imp.length > 0 && <CarteImplantations implantations={imp} accent={v?.data?.identite?.couleur_accent || undefined} />}
            <TableauEditable name="implantations" libelleLigne="implantation" triInitial="cp"
              colonnes={[{ cle: "nom", libelle: "Nom", requis: true, placeholder: "Paris 16e - Victor Hugo" }, { cle: "adresse", libelle: "Adresse", placeholder: "130 Avenue Victor Hugo" }, { cle: "cp", libelle: "Code postal", largeur: "120px", placeholder: "75116" }, { cle: "ville", libelle: "Ville", requis: true, placeholder: "Paris" }]}
              initial={imp.map((x) => ({ nom: x.nom ?? "", adresse: x.adresse ?? "", cp: x.cp ?? "", ville: x.ville ?? "" }))} />
            {imp.length === 0 && (
              <div className="row" style={{ alignItems: "center", gap: 12 }}><button className="btn s" formAction={importerImplantations} type="submit">Importer la liste fournie au démarrage</button><span className="hint" style={{ margin: 0 }}>Ou collez vos sites ci-dessus, un par ligne (un tableur exporté en « Nom | Adresse | CP | Ville » convient).</span></div>
            )}
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">⚔️</span><div><h2>Concurrents</h2><p className="muted">Claude qualifie tout mouvement de ces acteurs en risque ou opportunité, et les compare à vous.</p></div></header>
            <TableauEditable name="concurrents" libelleLigne="concurrent"
              colonnes={[{ cle: "nom", libelle: "Nom", requis: true, largeur: "26%", placeholder: "Concurrent A" }, { cle: "recherche", libelle: "Terme de recherche", largeur: "24%", placeholder: "Si le nom seul est ambigu" }, { cle: "note", libelle: "Ce qu'il faut savoir", placeholder: "Leader national, en rachat ; dense dans le 92" }]}
              initial={((e.concurrents ?? []) as { nom: string; note?: string; recherche?: string }[]).map((x) => ({ nom: x.nom ?? "", recherche: x.recherche ?? "", note: x.note ?? "" }))} />
            <p className="hint" style={{ margin: "8px 0 0" }}>Cette liste est la référence : un thème peut s&apos;y relier (Thèmes › « Compléter automatiquement ») et les consignes y renvoient avec <code>{"{concurrents}"}</code>. « Terme de recherche » sert quand le nom seul ramène autre chose (par exemple un nom commun).</p>
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📊</span><div><h2>Chiffres clés</h2><p className="muted">Ce qui permet à Claude de chiffrer un enjeu : nombre de patients, panier moyen, part du 100 % Santé, renouvellements attendus, effectifs, CA par région… Restez approximatif si besoin, mais donnez des ordres de grandeur.</p></div></header>
            <textarea name="chiffres_cles" style={{ minHeight: 120 }} defaultValue={T("chiffres_cles", e.chiffres_cles)} placeholder={"Exemple : 90 sites dont 50 en Île-de-France ; 40 % du chiffre d'affaires sur l'offre réglementée ; forte vague de renouvellements attendue en 2027."} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🧭</span><div><h2>Projets et priorités du moment</h2><p className="muted">Ce que la direction a en tête ces prochains mois. Un signal lié à un projet en cours monte en priorité.</p></div></header>
            <textarea name="projets" style={{ minHeight: 100 }} defaultValue={T("projets", e.projets)} placeholder={"Exemple : ouvertures prévues à Lyon et Strasbourg ; recrutement de 8 personnes ; lancement d'une nouvelle offre au printemps."} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🏭</span><div><h2>Fournisseurs et marques</h2><p className="muted">Un nom par ligne. Un mouvement chez eux vous concerne directement. Renvoi dans les consignes : <code>{"{fournisseurs}"}</code>.</p></div></header>
            <textarea name="fournisseurs" style={{ minHeight: 80 }} defaultValue={T("fournisseurs", e.fournisseurs)} placeholder={"Fournisseur A\nFournisseur B\nMarque C"} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🤝</span><div><h2>Partenaires</h2><p className="muted">Assureurs, réseaux, financeurs, plateformes dont vous dépendez. Renvoi dans les consignes : <code>{"{partenaires}"}</code>.</p></div></header>
            <TableauEditable name="partenaires" libelleLigne="partenaire"
              colonnes={[{ cle: "nom", libelle: "Nom", requis: true, largeur: "45%", placeholder: "Partenaire A" }, { cle: "type", libelle: "Type", placeholder: "Assureur, réseau, financement…" }]}
              initial={((e.partenaires ?? []) as { nom: string; type?: string }[]).map((x) => ({ nom: x.nom ?? "", type: x.type ?? "" }))} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📅</span><div><h2>Calendrier à surveiller</h2><p className="muted">Les dossiers suivis ajoutent les leurs automatiquement.</p></div></header>
            <TableauEditable name="calendrier" libelleLigne="échéance" triInitial="date"
              colonnes={[{ cle: "date", libelle: "Date", type: "date", requis: true, largeur: "170px" }, { cle: "libelle", libelle: "Événement", requis: true, placeholder: "Entrée en vigueur d'une nouvelle règle" }]}
              initial={((e.calendrier ?? []) as { date: string; libelle: string }[]).map((x) => ({ date: x.date ?? "", libelle: x.libelle ?? "" }))} />
          </section>
        </div>

        <aside className="reg-side">
          <div className="card resume">
            <div className="resume-t">Ce que Claude saura</div>
            <ul>
              <li><strong>{imp.length}</strong> implantation{imp.length > 1 ? "s" : ""}{nDepts ? ` dans ${nDepts} département${nDepts > 1 ? "s" : ""}` : ""} : repère les signaux locaux.</li>
              <li><strong>{(e.concurrents ?? []).length}</strong> concurrent{(e.concurrents ?? []).length > 1 ? "s" : ""} nommé{(e.concurrents ?? []).length > 1 ? "s" : ""} : suit leurs mouvements.</li>
              <li>{e.chiffres_cles ? "Chiffres clés renseignés : enjeux chiffrés." : <span style={{ color: "var(--warn)" }}>Pas de chiffres clés : enjeux qualitatifs seulement.</span>}</li>
              <li>{e.projets ? "Projets connus : priorise les signaux liés." : <span style={{ color: "var(--warn)" }}>Pas de projets renseignés.</span>}</li>
              <li><strong>{(e.calendrier ?? []).length}</strong> échéance{(e.calendrier ?? []).length > 1 ? "s" : ""} au calendrier.</li>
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

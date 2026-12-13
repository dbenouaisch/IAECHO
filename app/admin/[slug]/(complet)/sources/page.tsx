import Link from "next/link";
import { tenantBySlug, working } from "@/lib/config";
import { statsThemes } from "@/lib/stats";
import { vue } from "@/lib/themes";
import TableauEditable from "../../../TableauEditable";
import { saveSources } from "../../../actions";

export const dynamic = "force-dynamic";

type Ligne = Record<string, string>;

export default async function Sources({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const cfg = v?.data ?? {};
  const st = await statsThemes(t.id, cfg);
  const { sources } = vue(cfg);
  const entreprise = cfg.entreprise ?? {};
  const organismes: Ligne[] = Array.isArray(entreprise.emetteurs) ? entreprise.emetteurs : [];
  const pages: Ligne[] = Array.isArray(entreprise.pages) ? entreprise.pages : [];
  const hautes = organismes.filter((o) => /haute/i.test(String(o.importance ?? ""))).length;
  const dossier = `/admin/${slug}/entreprise`;

  return (
    <>
      <h1>Sources et organismes</h1>
      <p className="muted" style={{ margin: 0 }}>Ce qu&apos;Echo lit en plus de ses recherches web : les flux RSS chaque matin, les organismes dont il vérifie les publications, les pages qu&apos;il compare d&apos;un jour à l&apos;autre. Les recherches web sont dans <Link href={`/admin/${slug}/themes`}>Thèmes et recherches</Link>.</p>

      {st.illisibles.size > 0 && (
        <section className="card" style={{ borderLeft: "4px solid var(--warn)" }}>
          <h2 style={{ margin: 0 }}>À vérifier</h2>
          <p style={{ margin: "8px 0 0", fontSize: 14 }}><strong>{st.illisibles.size} flux illisible{st.illisibles.size > 1 ? "s" : ""}</strong> au dernier passage : {[...st.illisibles].join(", ")}. Vérifiez l&apos;adresse ou remplacez la source.</p>
        </section>
      )}

      <form action={saveSources} className="card sec" id="sources">
        <input type="hidden" name="slug" value={slug} />
        <header className="sec-h"><span className="sec-ico" aria-hidden="true">📡</span><div>
          <h2>Sources lues chaque matin<span className={`compte${sources.length ? "" : " vide"}`}>{sources.length}</span></h2>
          <p className="muted">Flux RSS de la presse et des sites officiels : datés, plus fiables que la recherche web. « Tout garder » pour une source de votre métier ; « Pertinent seulement » pour une source généraliste, dont Echo ne garde que ce qui se rapporte à une recherche.</p>
        </div></header>
        <TableauEditable name="sources" libelleLigne="source" colonnes={[
          { cle: "url", libelle: "Adresse du flux", requis: true, largeur: "36%", placeholder: "https://site.fr/feed/" },
          { cle: "nom", libelle: "Nom", largeur: "18%", placeholder: "Nom du média", demi: true },
          { cle: "filtre", libelle: "Filtre", largeur: "170px", placeholder: "Tout garder", options: ["Tout garder", "Pertinent seulement"], demi: true },
          { cle: "fenetre", libelle: "Nouveauté", largeur: "150px", placeholder: "Habituelle", options: ["Habituelle", "Jamais vu (14 jours)"], demi: true },
          { cle: "exclure", libelle: "Mots à exclure", placeholder: "séparés par des virgules" },
          { cle: "actif", libelle: "Active", largeur: "90px", placeholder: "Oui", options: ["Oui", "Non"] },
        ]} initial={sources.map((s) => ({ url: s.url, nom: s.nom, filtre: s.filtre === "pertinent" ? "Pertinent seulement" : "Tout garder", fenetre: s.fenetre_jours ? "Jamais vu (14 jours)" : "Habituelle", exclure: s.exclure.join(", "), actif: s.actif ? "Oui" : "Non" }))} />
        <div className="row"><button className="btn p" type="submit">Enregistrer les sources dans le brouillon</button></div>
      </form>

      <div className="grid two">
        <section className="card sec">
          <header className="sec-h"><span className="sec-ico" aria-hidden="true">🏛️</span><div>
            <h2>Organismes à surveiller<span className={`compte${organismes.length ? "" : " vide"}`}>{organismes.length}</span></h2>
            <p className="muted">Autorités, administrations, syndicats, financeurs. Echo vérifie que chacun a été consulté récemment : tous les 7 jours en importance haute, tous les 30 jours sinon.{organismes.length ? ` ${hautes} en importance haute.` : ""}</p>
          </div></header>
          <div><Link className="btn s" href={`${dossier}#emetteurs`}>Modifier les organismes</Link></div>
        </section>
        <section className="card sec">
          <header className="sec-h"><span className="sec-ico" aria-hidden="true">🔎</span><div>
            <h2>Pages surveillées<span className={`compte${pages.length ? "" : " vide"}`}>{pages.length}</span></h2>
            <p className="muted">Pages lues chaque matin sans recherche web (offres d&apos;un concurrent, dossier législatif) : Echo signale les nouveaux liens.</p>
          </div></header>
          <div><Link className="btn s" href={`${dossier}#pages`}>Modifier les pages</Link></div>
        </section>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Les organismes et les pages se saisissent dans le <Link href={dossier}>dossier d&apos;entreprise</Link>, avec les concurrents et les implantations qu&apos;ils complètent.</p>
    </>
  );
}

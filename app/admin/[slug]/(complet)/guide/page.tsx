import Link from "next/link";
import { CONFIGURATION, PILOTAGE, VEILLE, type Lien } from "../../../navigation";

export const metadata = { title: "Comment utiliser Echo" };

type Role = {
  n: number;
  verbe: string;
  nom: string;
  histoire: string;
  groupes: { titre: string; liens: Lien[] }[];
  arrivee: Lien;
  publier: boolean;
};

const ROLES: Role[] = [
  {
    n: 1, verbe: "Je lis", nom: "Dirigeant lecteur",
    histoire: "Vous ouvrez Echo pour savoir ce qui compte et ce qui vous attend. Vous lisez, vous réagissez aux articles (« Utile », « Hors sujet »), vous décidez.",
    groupes: [PILOTAGE], arrivee: PILOTAGE.liens[0], publier: false,
  },
  {
    n: 2, verbe: "Je réagis", nom: "Responsable de veille",
    histoire: "Vous faites évoluer la veille au fil de l'actualité : un mot-clé à ajouter, une source qui manque, un organisme à suivre. Vos changements vont dans un brouillon, que vous publiez.",
    groupes: [PILOTAGE, VEILLE], arrivee: VEILLE.liens[0], publier: true,
  },
  {
    n: 3, verbe: "Je règle", nom: "Administrateur",
    histoire: "Vous posez le cadre une fois : l'entreprise, les consignes, le planning, les lecteurs et l'apparence du mail. Ensuite, vous pilotez comme les autres.",
    groupes: [PILOTAGE, VEILLE, ...CONFIGURATION.map((g) => ({ titre: `Configuration · ${g.titre}`, liens: g.liens }))], arrivee: PILOTAGE.liens[0], publier: true,
  },
];

export default async function Guide({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const base = `/admin/${slug}`;
  return (
    <>
      <div className="row between">
        <div>
          <div className="guide-k">Guide</div>
          <h1 style={{ margin: 0 }}>Comment utiliser Echo</h1>
        </div>
        <Link className="btn s" href={base}>Retour au tableau de bord</Link>
      </div>
      <p className="muted" style={{ margin: 0, maxWidth: 820 }}>
        Le menu suit le fil <strong>je lis → je réagis → je règle</strong>. Chacun entre dans la console à l&apos;étage de son métier :
        le quotidien en haut (Pilotage), ce qu&apos;Echo surveille au milieu (Veille), le cadre posé une fois en bas (Configuration, repliée par défaut).
      </p>

      <div className="grid guide-roles">
        {ROLES.map((r) => (
          <section key={r.n} className="card guide-role" aria-labelledby={`role-${r.n}`}>
            <div><span className="guide-tag"><b>{r.n}</b>{r.verbe}</span></div>
            <h2 id={`role-${r.n}`}>{r.nom}</h2>
            <p className="muted" style={{ margin: 0 }}>{r.histoire}</p>
            <div className="guide-menu">
              {r.groupes.map((g) => (
                <div key={g.titre}>
                  <div className="guide-menu-t">{g.titre}</div>
                  {g.liens.map((l) => (
                    <Link key={l.href} href={base + l.href} className={l === r.arrivee ? "on" : ""}>{l.label}</Link>
                  ))}
                </div>
              ))}
            </div>
            <ul className="guide-meta">
              <li><strong>Commencez par :</strong> <Link href={base + r.arrivee.href}>{r.arrivee.label}</Link></li>
              <li><strong>{r.groupes.reduce((n, g) => n + g.liens.length, 0)} pages utiles.</strong> {r.publier ? "Vos modifications vont dans un brouillon : rien ne change avant « Publier »." : "Rien à régler : tout se lit."}</li>
            </ul>
          </section>
        ))}
      </div>

      <section className="card">
        <h2>Trois repères</h2>
        <ul className="guide-meta" style={{ marginTop: 8 }}>
          <li><strong>Le brouillon.</strong> Toute modification est d&apos;abord un brouillon. Les éditions n&apos;utilisent que la version publiée : pensez à publier avant l&apos;heure d&apos;envoi.</li>
          <li><strong>Les retours.</strong> Les boutons « Utile » et « Hors sujet » du mail ajustent la sélection lecteur par lecteur. Ils se lisent dans <Link href={`${base}/retours`}>Éditions et retours</Link>.</li>
          <li><strong>Les dossiers suivis.</strong> Les sujets qui durent (une loi, une réforme, un rachat) et leurs échéances sont dans <Link href={`${base}/dossiers`}>Dossiers suivis</Link>.</li>
        </ul>
      </section>
    </>
  );
}

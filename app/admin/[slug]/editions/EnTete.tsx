import Link from "next/link";

export type Onglet = "editions" | "articles" | "retours";

const ONGLETS: { cle: Onglet; label: string; court: string; href: (b: string) => string; aide: string }[] = [
  { cle: "editions", label: "Éditions", court: "Éditions", href: (b) => `${b}/editions`, aide: "Chaque passage d'Echo : ce qui a été lu, retenu, envoyé, et à qui." },
  { cle: "articles", label: "Articles envoyés", court: "Articles", href: (b) => `${b}/editions?vue=articles`, aide: "Tous les articles partis en édition réelle : triez-les, notez leur pertinence." },
  { cle: "retours", label: "Retours des lecteurs", court: "Retours", href: (b) => `${b}/retours`, aide: "Les « Utile » et « Hors sujet » des lecteurs, et ce qu'Echo en fait." },
];

/** En-tête commun aux trois vues « Éditions et retours », avec ses onglets. */
export default function EnTete({ slug, actif, droite }: { slug: string; actif: Onglet; droite?: React.ReactNode }) {
  const base = `/admin/${slug}`;
  const courant = ONGLETS.find((o) => o.cle === actif)!;
  return (
    <header className="ed-tete">
      <div className="ed-tete-l">
        <h1>Éditions et retours</h1>
        <p className="muted">{courant.aide}</p>
      </div>
      <div className="ed-tete-r">
        <nav className="onglets" aria-label="Vues">
          {ONGLETS.map((o) => (
            <Link key={o.cle} href={o.href(base)} className={o.cle === actif ? "on" : ""} aria-current={o.cle === actif ? "page" : undefined}>
              <span className="lg">{o.label}</span><span className="ct" aria-hidden="true">{o.court}</span>
            </Link>
          ))}
        </nav>
        {droite}
      </div>
    </header>
  );
}

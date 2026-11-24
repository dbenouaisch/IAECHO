"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Client = { slug: string; nom: string };

const ITEMS = [
  ["", "Tableau de bord"],
  ["/reglages", "Réglages"],
  ["/identite", "Identité du mail"],
  ["/entreprise", "Dossier d'entreprise"],
  ["/themes", "Thèmes et sources"],
  ["/destinataires", "Destinataires"],
  ["/consignes", "Consignes à Claude"],
  ["/tendances", "Tendances émergentes"],
  ["/apprentissage", "Apprentissage"],
  ["/dossiers", "Dossiers suivis"],
  ["/retours", "Retours des lecteurs"],
  ["/editions", "Éditions"],
  ["/appareils", "Appareils connectés"],
] as const;

const I = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  themes: "M4 6h16M4 12h16M4 18h10",
  people: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
  thumbs: "M7 10v11M7 10l4-8a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 17.3 21H7m0-11H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function MobileNav({
  slug,
  titre,
  sousTitre,
  brouillon,
  publish,
  discard,
  autres,
  superAdmin,
  logout,
}: {
  slug: string | null;
  titre: string;
  sousTitre?: string;
  brouillon?: { version: number; note: string; publiee: number | null } | null;
  publish?: (f: FormData) => Promise<void>;
  discard?: (f: FormData) => Promise<void>;
  autres: Client[];
  superAdmin: boolean;
  logout: () => Promise<void>;
}) {
  const path = usePathname();
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => setOuvert(false), [path]);
  useEffect(() => {
    document.body.style.overflow = ouvert ? "hidden" : "";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [ouvert]);

  const base = slug ? `/admin/${slug}` : "";
  const actif = (href: string) => (href === "" ? path === base : path.startsWith(base + href));
  const tabs: [string, string, string][] = [
    ["", "Accueil", I.home],
    ["/themes", "Thèmes", I.themes],
    ["/destinataires", "Lecteurs", I.people],
    ["/retours", "Retours", I.thumbs],
  ];
  const dansTabs = tabs.some(([h]) => actif(h));

  return (
    <>
      <header className="mtop">
        <div className="logo" aria-hidden="true">E</div>
        <div className="mtop-txt">
          <div className="mtop-t">{titre}</div>
          {sousTitre && <div className="mtop-s">{sousTitre}</div>}
        </div>
        {slug && brouillon && publish && (
          <form action={publish}>
            <input type="hidden" name="slug" value={slug} />
            <button className="mtop-pub" type="submit" aria-label={`Publier le brouillon v${brouillon.version}`}>
              <span className="dot" aria-hidden="true" />Publier
            </button>
          </form>
        )}
        {slug && !brouillon && <span className="mtop-ok" aria-label="Configuration à jour">À jour</span>}
        {!slug && (
          <button className="mtop-btn" type="button" onClick={() => setOuvert(true)} aria-label="Ouvrir le menu" aria-expanded={ouvert}>
            <Icon d="M4 7h16M4 12h16M4 17h16" />
          </button>
        )}
      </header>

      {slug && (
        <nav className="mtabs" aria-label="Navigation principale">
          {tabs.map(([h, l, d]) => (
            <Link key={h} href={base + h} className={actif(h) ? "on" : ""} aria-current={actif(h) ? "page" : undefined}>
              <Icon d={d} />
              <span>{l}</span>
            </Link>
          ))}
          <button type="button" className={!dansTabs || ouvert ? "on" : ""} onClick={() => setOuvert(true)} aria-expanded={ouvert} aria-haspopup="dialog">
            <Icon d={I.more} />
            <span>Plus</span>
          </button>
        </nav>
      )}

      {ouvert && (
        <div className="msheet-bg" onClick={() => setOuvert(false)}>
          <div className="msheet" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            <div className="msheet-grip" aria-hidden="true" />
            <div className="row between" style={{ marginBottom: 6 }}>
              <strong style={{ fontFamily: "Raleway,Arial", color: "var(--band)", fontSize: 17 }}>Menu</strong>
              <button className="btn s" type="button" onClick={() => setOuvert(false)}>Fermer</button>
            </div>
            {slug && brouillon && (
              <div className="msheet-draft">
                <div><strong>Brouillon v{brouillon.version} non publié</strong></div>
                <div className="muted">{brouillon.note || "Modifications en attente"}. Les éditions utilisent encore {brouillon.publiee ? `la v${brouillon.publiee}` : "aucune version"}.</div>
                <div className="row" style={{ marginTop: 10, flexWrap: "nowrap" }}>
                  {discard && (<form action={discard} style={{ flex: 1 }}><input type="hidden" name="slug" value={slug} /><button className="btn d" type="submit" style={{ width: "100%" }}>Abandonner</button></form>)}
                  {publish && (<form action={publish} style={{ flex: 1 }}><input type="hidden" name="slug" value={slug} /><button className="btn o" type="submit" style={{ width: "100%" }}>Publier</button></form>)}
                </div>
              </div>
            )}
            {slug && (
              <div className="msheet-list">
                {ITEMS.map(([h, l]) => (
                  <Link key={h} href={base + h} className={actif(h) ? "on" : ""} aria-current={actif(h) ? "page" : undefined}>
                    {l}
                    <span aria-hidden="true">›</span>
                  </Link>
                ))}
              </div>
            )}
            {(superAdmin || autres.length > 0) && (
              <>
                <div className="msheet-h">Clients</div>
                <div className="msheet-list">
                  {superAdmin && (
                    <Link href="/admin/clients" className={path === "/admin/clients" ? "on" : ""}>
                      Gérer les clients<span aria-hidden="true">›</span>
                    </Link>
                  )}
                  {autres.map((c) => (
                    <Link key={c.slug} href={`/admin/${c.slug}`}>
                      {c.nom}
                      <span aria-hidden="true">›</span>
                    </Link>
                  ))}
                </div>
              </>
            )}
            <form action={logout} style={{ marginTop: 14 }}>
              <button className="btn" type="submit" style={{ width: "100%" }}>Se déconnecter</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

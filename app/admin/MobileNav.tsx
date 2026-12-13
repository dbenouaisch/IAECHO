"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CONFIGURATION, GUIDE, PILOTAGE, VEILLE, estActif, type Groupe, type Lien } from "./navigation";

type Client = { slug: string; nom: string };

const GROUPES: Groupe[] = [PILOTAGE, VEILLE, ...CONFIGURATION.map((g) => ({ titre: `Configuration · ${g.titre}`, liens: g.liens }))];

const I = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  themes: "M4 6h16M4 12h16M4 18h10",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  folder: "M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z",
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
  lecture = false,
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
  lecture?: boolean;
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
  const actifL = (l: Lien) => estActif(path, base, l);
  const tabs: [Lien, string, string][] = [
    [PILOTAGE.liens[0], "Accueil", I.home],
    [PILOTAGE.liens[1], "Éditions", I.send],
    [PILOTAGE.liens[2], "Dossiers", I.folder],
    [VEILLE.liens[0], "Thèmes", I.themes],
  ];
  const dansTabs = tabs.some(([l]) => actifL(l));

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
        {(!slug || lecture) && (
          <button className="mtop-btn" type="button" onClick={() => setOuvert(true)} aria-label="Ouvrir le menu" aria-expanded={ouvert}>
            <Icon d="M4 7h16M4 12h16M4 17h16" />
          </button>
        )}
      </header>

      {slug && !lecture && (
        <nav className="mtabs" aria-label="Navigation principale">
          {tabs.map(([l, txt, d]) => (
            <Link key={l.href} href={base + l.href} className={actifL(l) ? "on" : ""} aria-current={actifL(l) ? "page" : undefined}>
              <Icon d={d} />
              <span>{txt}</span>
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
            {slug && !lecture && GROUPES.map((g) => (
              <div key={g.titre}>
                <div className="msheet-h">{g.titre}</div>
                <div className="msheet-list">
                  {g.liens.map((l) => (
                    <Link key={l.href} href={base + l.href} className={actifL(l) ? "on" : ""} aria-current={actifL(l) ? "page" : undefined}>
                      {l.label}
                      <span aria-hidden="true">›</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            {slug && (
              <div className="msheet-list" style={{ marginTop: 16 }}>
                <Link href={base + GUIDE.href} className={actifL(GUIDE) ? "on" : ""} aria-current={actifL(GUIDE) ? "page" : undefined}>
                  {GUIDE.label}
                  <span aria-hidden="true">›</span>
                </Link>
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

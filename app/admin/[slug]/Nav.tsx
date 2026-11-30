"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CONFIGURATION, GUIDE, PILOTAGE, VEILLE, configActive, estActif, type Lien } from "../navigation";

const CLE = "echo-nav-configuration";

export default function Nav({ slug }: { slug: string }) {
  const path = usePathname();
  const base = `/admin/${slug}`;
  const dedans = configActive(path, base);
  const [ouvert, setOuvert] = useState(dedans);

  // Configuration repliée par défaut ; ouverte si on y est, ou si l'utilisateur l'a laissée ouverte.
  useEffect(() => {
    if (dedans) { setOuvert(true); return; }
    try { setOuvert(localStorage.getItem(CLE) === "1"); } catch { /* stockage indisponible */ }
  }, [dedans]);
  const basculer = () => {
    const v = !ouvert;
    setOuvert(v);
    try { localStorage.setItem(CLE, v ? "1" : "0"); } catch { /* stockage indisponible */ }
  };

  const lien = (l: Lien, cls = "") => {
    const on = estActif(path, base, l);
    return (
      <Link key={l.href} href={base + l.href} className={`${cls}${on ? " on" : ""}`.trim()} aria-current={on ? "page" : undefined}>
        {l.label}
      </Link>
    );
  };

  return (
    <nav aria-label="Console" className="side-nav">
      {[PILOTAGE, VEILLE].map((g) => (
        <div key={g.titre} className="grp">
          <div className="grp-t">{g.titre}</div>
          {g.liens.map((l) => lien(l))}
        </div>
      ))}
      <div className="grp">
        <button type="button" className="tog" onClick={basculer} aria-expanded={ouvert} aria-controls="nav-configuration">
          <span>Configuration</span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
        <div id="nav-configuration" hidden={!ouvert}>
          {CONFIGURATION.map((g) => (
            <div key={g.titre}>
              <div className="sub-t">{g.titre}</div>
              {g.liens.map((l) => lien(l, "sub"))}
            </div>
          ))}
        </div>
      </div>
      {lien(GUIDE, "guide")}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const CLE = "echo-guide-masque";

/** Carte d'accès au guide sur le tableau de bord. Masquable : le guide reste dans le menu. */
export default function GuideCarte({ href }: { href: string }) {
  const [masque, setMasque] = useState(false);
  useEffect(() => {
    try { setMasque(localStorage.getItem(CLE) === "1"); } catch { /* stockage indisponible */ }
  }, []);
  if (masque) return null;
  const masquer = () => {
    setMasque(true);
    try { localStorage.setItem(CLE, "1"); } catch { /* stockage indisponible */ }
  };
  return (
    <section className="card guide-carte" aria-label="Guide d'utilisation">
      <div className="ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
      </div>
      <div style={{ flex: "1 1 320px" }}>
        <strong>Comment utiliser Echo selon votre rôle</strong>
        <div className="muted">Dirigeant, responsable de veille, administrateur : ce que chacun regarde dans la console et ce qu&apos;il y fait.</div>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn s" onClick={masquer}>Masquer</button>
        <Link className="btn s p" href={href}>Voir le guide</Link>
      </div>
    </section>
  );
}

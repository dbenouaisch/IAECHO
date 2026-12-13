"use client";

import { useEffect, useRef, useState } from "react";

type Dest = { email: string; nom: string; role?: string; actif: boolean };

/** Liste déroulante à cocher : choisit les destinataires d'un envoi immédiat. */
export default function ChoixDestinataires({ dests }: { dests: Dest[] }) {
  const [choisis, setChoisis] = useState<string[]>(dests.filter((d) => d.actif).map((d) => d.email));
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const clic = (e: MouseEvent) => { if (boite.current && !boite.current.contains(e.target as Node)) setOuvert(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", esc); };
  }, []);

  const bascule = (e: string) => setChoisis((c) => (c.includes(e) ? c.filter((x) => x !== e) : [...c, e]));
  const tous = choisis.length === dests.length;
  const resume = choisis.length === 0 ? "Choisir les destinataires…"
    : choisis.length === 1 ? (dests.find((d) => d.email === choisis[0])?.nom || choisis[0])
    : tous ? `Tous les destinataires (${choisis.length})` : `${choisis.length} destinataires sélectionnés`;

  return (
    <div className="multi" ref={boite}>
      {choisis.map((e) => <input key={e} type="hidden" name="dest" value={e} />)}
      <button type="button" className="multi-btn" aria-haspopup="listbox" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <span className={choisis.length ? "" : "muted"}>{resume}</span>
        <span aria-hidden="true" className="multi-chev">▾</span>
      </button>
      {ouvert && (
        <div className="multi-pop" role="listbox" aria-multiselectable="true">
          <label className="multi-opt multi-all">
            <input type="checkbox" checked={tous} onChange={() => setChoisis(tous ? [] : dests.map((d) => d.email))} />
            <span><strong>Tout sélectionner</strong></span>
          </label>
          {dests.map((d) => (
            <label key={d.email} className="multi-opt" role="option" aria-selected={choisis.includes(d.email)}>
              <input type="checkbox" checked={choisis.includes(d.email)} onChange={() => bascule(d.email)} />
              <span>
                <strong>{d.nom || d.email}</strong>{!d.actif && <span className="tag warn" style={{ marginLeft: 6 }}>Inactif</span>}
                <span className="muted" style={{ display: "block", fontSize: 13 }}>{[d.role, d.email].filter(Boolean).join(" · ")}</span>
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

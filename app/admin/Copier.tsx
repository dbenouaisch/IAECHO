"use client";

import { useState } from "react";

/** Valeur en lecture seule avec bouton « Copier » (aucun secret : URL, identifiant, message type). */
export default function Copier({ valeur, multiligne = false, libelle = "Copier" }: { valeur: string; multiligne?: boolean; libelle?: string }) {
  const [ok, setOk] = useState(false);
  const copier = async () => {
    try { await navigator.clipboard.writeText(valeur); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* presse-papiers refusé : la valeur reste sélectionnable */ }
  };
  return (
    <div className={`copier${multiligne ? " multi" : ""}`}>
      {multiligne ? <textarea readOnly value={valeur} rows={5} onFocus={(e) => e.currentTarget.select()} /> : <input type="text" readOnly value={valeur} onFocus={(e) => e.currentTarget.select()} />}
      <button type="button" className={`btn s${ok ? " copie" : ""}`} onClick={copier}>{ok ? "Copié ✓" : libelle}</button>
    </div>
  );
}

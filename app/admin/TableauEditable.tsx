"use client";

import { useMemo, useState } from "react";

/** demi : sur mobile, la cellule occupe une demi-largeur (à placer par paires consécutives). options : suggestions proposées à la saisie. */
export type Colonne = { cle: string; libelle: string; type?: "text" | "date" | "url"; largeur?: string; placeholder?: string; requis?: boolean; demi?: boolean; options?: string[] };
type Ligne = Record<string, string>;

/**
 * Tableau éditable : tri par colonne, filtre, ajout, suppression, collage de lignes.
 * Envoie le contenu au serveur dans un champ caché `<name>` (JSON), avec le formulaire parent.
 */
export default function TableauEditable({ name, colonnes, initial, libelleLigne = "ligne", triInitial }: { name: string; colonnes: Colonne[]; initial: Ligne[]; libelleLigne?: string; triInitial?: string }) {
  const [lignes, setLignes] = useState<Ligne[]>(() => initial.map((l) => ({ ...l, _id: l._id ?? Math.random().toString(36).slice(2) })));
  const [tri, setTri] = useState<{ cle: string; sens: 1 | -1 } | null>(triInitial ? { cle: triInitial, sens: 1 } : null);
  const [filtre, setFiltre] = useState("");
  const [coller, setColler] = useState(false);
  const [texte, setTexte] = useState("");

  const affichees = useMemo(() => {
    const f = filtre.trim().toLowerCase();
    let l = f ? lignes.filter((x) => colonnes.some((c) => (x[c.cle] ?? "").toLowerCase().includes(f))) : lignes;
    if (tri) l = [...l].sort((a, b) => (a[tri.cle] ?? "").localeCompare(b[tri.cle] ?? "", "fr", { numeric: true }) * tri.sens);
    return l;
  }, [lignes, tri, filtre, colonnes]);

  const maj = (id: string, cle: string, v: string) => setLignes((ls) => ls.map((l) => (l._id === id ? { ...l, [cle]: v } : l)));
  const supprimer = (id: string) => setLignes((ls) => ls.filter((l) => l._id !== id));
  const ajouter = () => { const n: Ligne = { _id: Math.random().toString(36).slice(2) }; colonnes.forEach((c) => (n[c.cle] = "")); setLignes((ls) => [n, ...ls]); setTri(null); setFiltre(""); };
  const importer = () => {
    const nouvelles = texte.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const parts = l.split(/\s*[|\t;]\s*/);
      const n: Ligne = { _id: Math.random().toString(36).slice(2) };
      colonnes.forEach((c, i) => (n[c.cle] = parts[i] ?? ""));
      return n;
    }).filter((n) => n[colonnes[0].cle]);
    setLignes((ls) => [...ls, ...nouvelles]); setTexte(""); setColler(false);
  };
  const vider = () => { if (confirm(`Supprimer les ${lignes.length} ${libelleLigne}s ?`)) setLignes([]); };
  const cliqueTri = (cle: string) => setTri((t) => (t?.cle === cle ? (t.sens === 1 ? { cle, sens: -1 } : null) : { cle, sens: 1 }));
  const incompletes = lignes.filter((l) => colonnes.some((c) => c.requis && !(l[c.cle] ?? "").trim())).length;

  return (
    <div className="tedit">
      <input type="hidden" name={name} value={JSON.stringify(lignes.map(({ _id, ...r }) => r))} />
      {colonnes.filter((c) => c.options).map((c) => <datalist key={c.cle} id={`${name}-${c.cle}-opts`}>{c.options!.map((o) => <option key={o} value={o} />)}</datalist>)}
      <div className="tedit-bar">
        <input type="search" placeholder={`Rechercher parmi ${lignes.length} ${libelleLigne}${lignes.length > 1 ? "s" : ""}…`} value={filtre} onChange={(e) => setFiltre(e.target.value)} aria-label="Rechercher" />
        <button type="button" className="btn s p" onClick={ajouter}>+ Ajouter</button>
        <button type="button" className="btn s" onClick={() => setColler((c) => !c)} aria-expanded={coller}>Coller une liste</button>
        {lignes.length > 0 && <button type="button" className="btn s d" onClick={vider}>Tout supprimer</button>}
      </div>
      {coller && (
        <div className="tedit-coller">
          <textarea value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={`Une ${libelleLigne} par ligne, colonnes séparées par | ou tabulation (copie depuis un tableur) :\n${colonnes.map((c) => c.libelle).join(" | ")}`} style={{ minHeight: 110, fontFamily: "ui-monospace, monospace", fontSize: 13 }} />
          <div className="row"><button type="button" className="btn s p" onClick={importer} disabled={!texte.trim()}>Importer</button><button type="button" className="btn s" onClick={() => setColler(false)}>Annuler</button></div>
        </div>
      )}
      <div className="tedit-scroll">
        <table className="tedit-table">
          <thead><tr>
            {colonnes.map((c) => (
              <th key={c.cle} style={{ width: c.largeur }} aria-sort={tri?.cle === c.cle ? (tri.sens === 1 ? "ascending" : "descending") : "none"}>
                <button type="button" className={`tedit-th${tri?.cle === c.cle ? " on" : ""}`} onClick={() => cliqueTri(c.cle)} title="Trier">{c.libelle}<span aria-hidden="true">{tri?.cle === c.cle ? (tri.sens === 1 ? " ↑" : " ↓") : " ↕"}</span></button>
              </th>
            ))}
            <th style={{ width: 44 }} />
          </tr></thead>
          <tbody>
            {affichees.map((l) => (
              <tr key={l._id} className={colonnes.some((c) => c.requis && !(l[c.cle] ?? "").trim()) ? "incomplete" : ""}>
                {colonnes.map((c) => (
                  <td key={c.cle} data-label={c.libelle} className={c.demi ? "demi" : undefined}><input type={c.type === "date" ? "date" : "text"} value={l[c.cle] ?? ""} placeholder={c.placeholder} list={c.options ? `${name}-${c.cle}-opts` : undefined} onChange={(e) => maj(l._id, c.cle, e.target.value)} aria-label={c.libelle} /></td>
                ))}
                <td className="tedit-del"><button type="button" onClick={() => supprimer(l._id)} aria-label={`Supprimer cette ${libelleLigne}`} title="Supprimer">×</button></td>
              </tr>
            ))}
            {!affichees.length && <tr><td colSpan={colonnes.length + 1} className="muted" style={{ textAlign: "center", padding: 18 }}>{lignes.length ? "Aucun résultat pour cette recherche." : "Rien pour l’instant. Cliquez sur « + Ajouter » ou « Coller une liste »."}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="tedit-foot">
        <span className="muted">{lignes.length} {libelleLigne}{lignes.length > 1 ? "s" : ""}{filtre && affichees.length !== lignes.length ? ` · ${affichees.length} affichée${affichees.length > 1 ? "s" : ""}` : ""}{tri ? ` · triées par ${colonnes.find((c) => c.cle === tri.cle)?.libelle.toLowerCase()}` : ""}</span>
        {incompletes > 0 && <span className="tag warn">{incompletes} incomplète{incompletes > 1 ? "s" : ""}</span>}
      </div>
    </div>
  );
}

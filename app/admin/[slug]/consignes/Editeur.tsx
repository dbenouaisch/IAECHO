"use client";
import { chemin } from "@/lib/chemin";

import { useEffect, useMemo, useRef, useState } from "react";
import { qualite } from "@/lib/qualite-consignes";

type Point = { ok: boolean; texte: string };
type Qualite = { score: number; niveau: "vide" | "a_enrichir" | "solide"; points: Point[]; mots: number };
type Version = { version: number; statut: string; date: string; texte: string | null };
export type Carte = {
  cle: string; titre: string; etape: number; essentielle: boolean; perso: boolean; valeur: string; exemple?: string;
  aide: { quand: string; effet: string; conseil: string }; qualite: Qualite; historique: Version[];
  effet?: { editions: number; lus: number; retenus: number; taux: number | null; note_insuffisante: number; hors_sujet: number } | null;
};
type Etape = { n: number; nom: string; aide: string };
type Modele = { titre: string; aide: string; texte: string };

const FORM = "consignes-form";
const NIVEAU: Record<Qualite["niveau"], string> = { vide: "Vide", a_enrichir: "À enrichir", solide: "Solide" };
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const nbMots = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function Jauge({ q }: { q: Qualite }) {
  return (
    <span className={`cs-jauge ${q.niveau}`}>
      <span className="cs-jauge-l">{NIVEAU[q.niveau]}</span>
      <span className="cs-jauge-b" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= q.score ? "on" : ""} />)}</span>
      <span className="sr">{q.score} sur 5</span>
    </span>
  );
}

export default function Editeur({ action, slug, etapes, cartes, renvois, concurrents, modeles, suggestions, ajout, ok }: {
  action: (f: FormData) => void | Promise<void>; slug: string; etapes: readonly Etape[]; cartes: Carte[];
  renvois: { cle: string; n: number }[]; concurrents: string[]; modeles: readonly Modele[]; suggestions?: React.ReactNode; ajout?: string; ok?: boolean;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(cartes.map((c) => [c.cle, c.valeur])));
  const [ouvertes, setOuvertes] = useState<Record<string, boolean>>({});
  const [nouvTitre, setNouvTitre] = useState("");
  const [nouvTexte, setNouvTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  // Dernière position du curseur dans chaque consigne : un clic sur « Insérer » fait perdre le focus au champ.
  const curseurs = useRef<Record<string, [number, number]>>({});
  const nouvRef = useRef<HTMLTextAreaElement | null>(null);

  // Qualité recalculée en direct pendant la saisie.
  const qual = useMemo(() => Object.fromEntries(cartes.map((c) => [c.cle, qualite(c.cle, vals[c.cle] ?? "", concurrents)])), [vals, cartes, concurrents]);
  const modifiees = useMemo(() => cartes.filter((c) => (vals[c.cle] ?? "") !== c.valeur).map((c) => c.cle), [vals, cartes]);
  const nbModifs = modifiees.length + (nouvTexte.trim() ? 1 : 0);

  useEffect(() => {
    const avant = (e: BeforeUnloadEvent) => { if (nbModifs && !envoi) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", avant);
    return () => window.removeEventListener("beforeunload", avant);
  }, [nbModifs, envoi]);

  const inserer = (cle: string, renvoi: string) => {
    const el = refs.current[cle];
    const v = vals[cle] ?? "";
    const tag = `{${renvoi}}`;
    const [debut, fin] = curseurs.current[cle] ?? [v.length, v.length];
    const avant = v.slice(0, debut), apres = v.slice(fin);
    const sep = avant && !/\s$/.test(avant) ? " " : "";
    const nv = avant + sep + tag + apres;
    setVals((s) => ({ ...s, [cle]: nv }));
    const p = (avant + sep + tag).length;
    curseurs.current[cle] = [p, p];
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(p, p); } });
  };
  const ouvrir = (cle: string, texte?: string) => {
    setOuvertes((s) => ({ ...s, [cle]: true }));
    if (texte !== undefined) setVals((s) => ({ ...s, [cle]: texte }));
    requestAnimationFrame(() => refs.current[cle]?.focus());
  };
  const modele = (m: Modele) => { setNouvTitre(m.titre); setNouvTexte(m.texte); requestAnimationFrame(() => nouvRef.current?.focus()); };

  const parEtape = (n: number) => cartes.filter((c) => c.etape === n);
  const Bouton = ({ cls = "" }: { cls?: string }) => <button className={`btn p ${cls}`} type="submit" form={FORM} disabled={envoi}>{envoi ? "Enregistrement…" : "Enregistrer dans le brouillon"}</button>;

  return (
    <div className="cs">
      <form id={FORM} action={action} onSubmit={() => setEnvoi(true)} hidden><input type="hidden" name="slug" value={slug} /></form>

      <header className="cs-tete">
        <div className="cs-tete-l">
          <h1>Consignes à Claude</h1>
          <p className="muted">Le briefing que Claude relit à chaque édition. Chaque consigne agit à une étape précise du travail d&apos;Echo : voici lesquelles, et ce qu&apos;elles valent aujourd&apos;hui.</p>
        </div>
        <div className="cs-tete-r">
          {nbModifs > 0 ? <span className="cs-modif" role="status"><i aria-hidden="true" />{nbModifs} consigne{nbModifs > 1 ? "s" : ""} modifiée{nbModifs > 1 ? "s" : ""}, non enregistrée{nbModifs > 1 ? "s" : ""}</span>
            : ok ? <span className="cs-modif ok" role="status">Enregistré dans le brouillon : publiez-le pour que l&apos;édition suivante en tienne compte.</span> : null}
          <Bouton />
        </div>
      </header>

      <section className="card cs-parcours" aria-labelledby="parcours-t">
        <div className="cs-sec-h">
          <h2 id="parcours-t">Le parcours d&apos;une édition</h2>
          <div className="cs-legende"><span><i className="solide" />Solide</span><span><i className="a_enrichir" />À enrichir</span><span><i className="vide" />Vide</span></div>
        </div>
        <ol className="cs-etapes">
          {etapes.map((e) => (
            <li key={e.n}>
              <span className="cs-etape-n">Étape {e.n}</span>
              <span className="cs-etape-t">{e.nom}</span>
              {parEtape(e.n).map((c) => (
                <a key={c.cle} href={`#c-${c.cle}`} className={`cs-etape-c ${qual[c.cle].niveau}`}><i aria-hidden="true" />{c.titre}<span className="sr"> : {NIVEAU[qual[c.cle].niveau]}</span></a>
              ))}
              {!parEtape(e.n).length && <span className="muted" style={{ fontSize: 12.5 }}>{e.aide}</span>}
            </li>
          ))}
        </ol>
      </section>

      {suggestions}

      <div className="cs-corps">
        <nav className="cs-sommaire" aria-label="Sommaire des consignes">
          <div className="cs-sommaire-t">Sommaire</div>
          {cartes.map((c) => (
            <a key={c.cle} href={`#c-${c.cle}`} className={modifiees.includes(c.cle) ? "modif" : ""}>
              <span>{c.titre}</span>
              <span className={`cs-som-n ${qual[c.cle].niveau}`}>{modifiees.includes(c.cle) ? "●" : qual[c.cle].niveau === "vide" ? "vide" : `${qual[c.cle].score}/5`}</span>
            </a>
          ))}
          <a href="#ajouter" className="cs-som-aj">+ Ajouter une consigne</a>
        </nav>

        <div className="cs-cartes">
          {cartes.map((c) => {
            const v = vals[c.cle] ?? "";
            const modif = modifiees.includes(c.cle);
            const replie = !c.essentielle && !c.valeur.trim() && !ouvertes[c.cle] && !v.trim();
            const etape = etapes.find((e) => e.n === c.etape);
            if (replie) return (
              <section key={c.cle} id={`c-${c.cle}`} className="cs-carte cs-vide">
                <div className="cs-vide-c">
                  <div className="cs-carte-titre"><span className="cs-etiq">{c.etape} · {etape?.nom}</span><span className="cs-nom">{c.titre}</span><span className="cs-badge neutre">facultative · vide</span></div>
                  <p>{c.aide.effet}</p>
                </div>
                <div className="cs-vide-a">
                  {c.exemple && <button type="button" className="btn" onClick={() => ouvrir(c.cle, c.exemple)}>Partir d&apos;un modèle</button>}
                  <button type="button" className="btn p" onClick={() => ouvrir(c.cle)}>Écrire la consigne</button>
                </div>
              </section>
            );
            return (
              <section key={c.cle} id={`c-${c.cle}`} className={`cs-carte${modif ? " modif" : ""}${ajout === c.cle ? " ajout" : ""}`}>
                <div className="cs-carte-h">
                  <div className="cs-carte-titre">
                    <span className="cs-etiq">{c.etape} · {etape?.nom}</span>
                    <label htmlFor={`t-${c.cle}`} className="cs-nom">{c.titre}</label>
                    {c.essentielle && <span className="cs-badge ess">essentielle</span>}
                    {c.perso && <span className="cs-badge neutre">personnalisée</span>}
                    {modif && <span className="cs-badge modif">● modifiée</span>}
                    {ajout === c.cle && !modif && <span className="cs-badge ok">suggestion ajoutée</span>}
                  </div>
                  <Jauge q={qual[c.cle]} />
                </div>
                <div className="cs-zone">
                  <textarea id={`t-${c.cle}`} name={`c_${c.cle}`} form={FORM} ref={(el) => { refs.current[c.cle] = el; }} value={v}
                    onChange={(e) => setVals((s) => ({ ...s, [c.cle]: e.target.value }))}
                    onSelect={(e) => { const t = e.currentTarget; curseurs.current[c.cle] = [t.selectionStart, t.selectionEnd]; }} rows={Math.min(14, Math.max(4, Math.ceil(v.length / 95) + 1))}
                    placeholder={c.exemple ? `Exemple : ${c.exemple}` : "Votre consigne, à l'impératif."} />
                  <div className="cs-inserer">
                    <span>Insérer une liste à jour :</span>
                    {renvois.map((r) => (
                      <button key={r.cle} type="button" className={r.n ? "" : "vide"} onClick={() => inserer(c.cle, r.cle)} title={r.n ? `Remplacé à chaque édition par la liste du dossier d'entreprise` : "Liste vide dans le dossier d'entreprise"}>
                        {`{${r.cle}}`} <span>· {r.n || "à renseigner"}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {qual[c.cle].points.length > 0 && (
                  <ul className="cs-points" aria-label="Contrôle de la consigne">
                    {qual[c.cle].points.map((p, i) => <li key={i} className={p.ok ? "ok" : "ko"}><span aria-hidden="true">{p.ok ? "✓" : "!"}</span>{p.texte}</li>)}
                  </ul>
                )}
                {c.effet && (
                  <div className="cs-effet">
                    <div className="cs-effet-h"><span>Effet sur les {c.effet.editions} dernières éditions</span><a href={chemin(`/admin/${slug}/editions`)}>Voir les éditions</a></div>
                    <dl>
                      <div><dt>des articles lus retenus</dt><dd>{c.effet.taux ?? "–"}{c.effet.taux !== null ? " %" : ""}</dd></div>
                      <div><dt>écartés pour note trop basse</dt><dd>{c.effet.note_insuffisante}</dd></div>
                      <div><dt>« hors sujet » des lecteurs en 7 jours</dt><dd className={c.effet.hors_sujet ? "ko" : ""}>{c.effet.hors_sujet}</dd></div>
                    </dl>
                  </div>
                )}
                <details className="cs-aide">
                  <summary>À quoi sert cette consigne</summary>
                  <div className="cs-aide-g">
                    <div><strong>Quand</strong><p>{c.aide.quand}</p></div>
                    <div><strong>Ce que ça change</strong><p>{c.aide.effet}</p></div>
                    <div><strong>{c.exemple ? "Exemple qui marche" : "Conseil"}</strong><p>{c.exemple ?? c.aide.conseil}</p>{c.exemple && v.trim() !== c.exemple && <button type="button" className="cs-lien" onClick={() => ouvrir(c.cle, v.trim() ? `${v.trim()}\n${c.exemple}` : c.exemple)}>Ajouter cet exemple à la consigne</button>}</div>
                  </div>
                </details>
                <div className="cs-pied">
                  <span>{nbMots(v)} mots{c.historique[0] ? ` · modifiée le ${dateFr(c.historique[0].date)} (v${c.historique[0].version})` : ""}{modif ? " · non enregistrée" : ""}</span>
                  <span className="cs-pied-a">
                    {modif && <button type="button" className="cs-lien" onClick={() => setVals((s) => ({ ...s, [c.cle]: c.valeur }))}>Annuler la modification</button>}
                    {c.historique.length > 1 && (
                      <details className="cs-histo">
                        <summary>Historique ({c.historique.length})</summary>
                        <ol>
                          {c.historique.map((h, i) => (
                            <li key={i}>
                              <div className="cs-histo-h"><strong>v{h.version}</strong> · {dateFr(h.date)}{h.statut === "publie" ? " · publiée" : h.statut === "brouillon" ? " · brouillon" : ""}</div>
                              <p>{h.texte ?? <em>consigne supprimée</em>}</p>
                              {h.texte && h.texte !== v && <button type="button" className="cs-lien" onClick={() => setVals((s) => ({ ...s, [c.cle]: h.texte ?? "" }))}>Reprendre ce texte</button>}
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </span>
                </div>
              </section>
            );
          })}

          <section id="ajouter" className="card cs-ajout" aria-labelledby="aj-t">
            <div>
              <h2 id="aj-t">Ajouter une consigne</h2>
              <p className="muted">Choisissez un modèle prêt à adapter, ou partez d&apos;une page blanche.</p>
            </div>
            <div className="cs-modeles">
              {modeles.map((m) => (
                <button key={m.titre} type="button" className={nouvTitre === m.titre ? "on" : ""} onClick={() => modele(m)}><strong>{m.titre}</strong><span>{m.aide}</span></button>
              ))}
              <button type="button" className={`libre${nouvTitre && !modeles.some((m) => m.titre === nouvTitre) ? " on" : ""}`} onClick={() => { setNouvTitre(""); setNouvTexte(""); requestAnimationFrame(() => document.getElementById("nouvelle_titre")?.focus()); }}><strong>+ Consigne libre</strong><span>Un titre en clair, le texte à l&apos;impératif.</span></button>
            </div>
            <div className="cs-ajout-f">
              <div className="field"><label htmlFor="nouvelle_titre">Titre</label><input id="nouvelle_titre" name="nouvelle_titre" form={FORM} type="text" value={nouvTitre} onChange={(e) => setNouvTitre(e.target.value)} placeholder="Ton de rédaction" /></div>
              <div className="field"><label htmlFor="nouvelle_valeur">Texte de la consigne</label><textarea id="nouvelle_valeur" name="nouvelle_valeur" form={FORM} ref={nouvRef} rows={4} value={nouvTexte} onChange={(e) => setNouvTexte(e.target.value)} placeholder="Écris sans anglicisme, et signale toujours quand un concurrent direct est cité." /></div>
              {/\[[A-ZÉÈ0-9 ]+\]/.test(nouvTexte) && <p className="hint" style={{ margin: 0 }}>Remplacez les passages entre crochets avant d&apos;enregistrer.</p>}
            </div>
          </section>
        </div>
      </div>

      <div className={`cs-barre${nbModifs ? " on" : ""}`} aria-hidden={!nbModifs}>
        <span>{nbModifs} modification{nbModifs > 1 ? "s" : ""} non enregistrée{nbModifs > 1 ? "s" : ""}</span>
        <Bouton />
      </div>
    </div>
  );
}

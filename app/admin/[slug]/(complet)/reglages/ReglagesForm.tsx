"use client";

import { useState } from "react";

type Cfg = Record<string, any>;
const JOURS: [string, string, string][] = [["lun", "L", "Lundi"], ["mar", "M", "Mardi"], ["mer", "M", "Mercredi"], ["jeu", "J", "Jeudi"], ["ven", "V", "Vendredi"], ["sam", "S", "Samedi"], ["dim", "D", "Dimanche"]];
const NOMJ: Record<string, string> = Object.fromEntries(JOURS.map(([k, , l]) => [k, l.toLowerCase()]));
const LANGUES = [["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["de", "Allemand"], ["it", "Italien"], ["pt", "Portugais"], ["nl", "Néerlandais"]];
const PAYS = [["FR", "France"], ["BE", "Belgique"], ["CH", "Suisse"], ["LU", "Luxembourg"], ["CA", "Canada"], ["GB", "Royaume-Uni"], ["US", "États-Unis"], ["ES", "Espagne"], ["DE", "Allemagne"], ["IT", "Italie"]];
const FUSEAUX = ["Europe/Paris", "Europe/Brussels", "Europe/Zurich", "Europe/London", "America/Montreal", "America/New_York", "Africa/Casablanca", "Asia/Dubai"];

/** Interrupteur accessible, qui envoie une case à cocher classique au serveur. */
function Switch({ name, label, hint, checked, onChange }: { name: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="sw-row">
      <input type="checkbox" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="sw-input" />
      <span className={`switch${checked ? " on" : ""}`} aria-hidden="true"><span className="knob" /></span>
      <span className="sw-txt"><span className="sw-label">{label}</span>{hint && <span className="hint">{hint}</span>}</span>
    </label>
  );
}

function Num({ name, label, hint, unit, value, min, max, step = 1, onChange }: { name: string; label: string; hint: string; unit: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="stepper">
        <button type="button" aria-label="Diminuer" onClick={() => onChange(clamp(value - step))}>−</button>
        <input id={name} name={name} type="number" value={value} min={min} max={max} step={step} onChange={(e) => onChange(clamp(Number(e.target.value) || min))} />
        <span className="unit">{unit}</span>
        <button type="button" aria-label="Augmenter" onClick={() => onChange(clamp(value + step))}>+</button>
      </div>
      <div className="hint">{hint}</div>
    </div>
  );
}

function Sel({ name, label, hint, value, opts, onChange }: { name: string; label: string; hint?: string; value: string; opts: (string | [string, string])[]; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select id={name} name={name} value={value} onChange={(e) => onChange(e.target.value)}>
        {opts.map((o) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>)}
      </select>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

function Txt({ name, label, hint, value, type = "text", placeholder, onChange, required }: { name: string; label: string; hint?: string; value: string; type?: string; placeholder?: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} value={value} placeholder={placeholder} required={required} onChange={(e) => onChange(e.target.value)} />
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export default function ReglagesForm({ slug, cfg, action, heureTache }: { slug: string; cfg: Cfg; action: (f: FormData) => Promise<void>; heureTache: string }) {
  const e0 = cfg.entreprise ?? {}, p0 = cfg.planning ?? {}, c0 = cfg.collecte ?? {}, a0 = cfg.analyse ?? {};
  const [e, setE] = useState({ nom: e0.nom ?? "", site: e0.site ?? "", secteur: e0.secteur ?? "", langue: e0.langue ?? "fr", pays: e0.pays ?? "FR" });
  const [p, setP] = useState({ actif: p0.actif !== false, jours: (p0.jours ?? ["lun", "mar", "mer", "jeu", "ven"]) as string[], heure: p0.heure ?? heureTache, fuseau: p0.fuseau ?? "Europe/Paris", jour_recap: p0.jour_recap ?? "ven", envoyer_si_vide: !!p0.envoyer_si_vide });
  const [c, setC] = useState({ fraicheur_heures: c0.fraicheur_heures ?? 30, fraicheur_lundi_heures: c0.fraicheur_lundi_heures ?? 78, articles_par_theme: c0.articles_par_theme ?? 10, recherches_web_max: c0.recherches_web_max ?? 30, recherche_web: c0.recherche_web !== false });
  const [a, setA] = useState({ score_min: a0.score_min ?? 3, max_articles: a0.max_articles ?? 15, anti_repetition_jours: a0.anti_repetition_jours ?? 3, anti_repetition_recap_jours: a0.anti_repetition_recap_jours ?? 7, essentiel_du_jour: a0.essentiel_du_jour !== false });
  const [alerte, setAlerte] = useState(cfg.alertes?.email ?? "");

  const toggleJour = (k: string) => setP((x) => ({ ...x, jours: x.jours.includes(k) ? x.jours.filter((j) => j !== k) : JOURS.map(([j]) => j).filter((j) => j === k || x.jours.includes(j)) }));
  const joursTxt = p.jours.length === 7 ? "tous les jours" : p.jours.length === 5 && !p.jours.includes("sam") && !p.jours.includes("dim") ? "du lundi au vendredi" : p.jours.length ? "le " + p.jours.map((j) => NOMJ[j]).join(", ") : "aucun jour";
  const exigence = a.score_min >= 5 ? "très exigeant" : a.score_min === 4 ? "exigeant" : a.score_min === 3 ? "équilibré" : "large";

  return (
    <form action={action} className="reg">
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Réglages</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>

      <div className="reg-grid">
        <div className="reg-main">
          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🏢</span><div><h2>Entreprise</h2><p className="muted">Pour cibler la collecte et personnaliser l&apos;analyse.</p></div></header>
            <div className="fields two">
              <Txt name="entreprise_nom" label="Nom" value={e.nom} required onChange={(v) => setE({ ...e, nom: v })} hint="Dans le bandeau du mail et dans « Enjeu pour … »." />
              <Txt name="entreprise_secteur" label="Secteur d'activité" value={e.secteur} placeholder="Audioprothèse" onChange={(v) => setE({ ...e, secteur: v })} hint="En quelques mots." />
              <Txt name="entreprise_site" label="Site web" value={e.site} type="url" placeholder="https://" onChange={(v) => setE({ ...e, site: v })} hint="Pour repérer l'entreprise dans la presse." />
              <div className="fields two tight">
                <Sel name="langue" label="Langue" value={e.langue} opts={LANGUES as [string, string][]} onChange={(v) => setE({ ...e, langue: v })} />
                <Sel name="pays" label="Pays ciblé" value={e.pays} opts={PAYS as [string, string][]} onChange={(v) => setE({ ...e, pays: v })} />
              </div>
            </div>
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🗓️</span><div><h2>Planning</h2><p className="muted">Quand Echo écrit. L&apos;heure réelle est celle de la tâche Claude ({heureTache}).</p></div></header>
            <Switch name="actif" label="Agent actif" hint="Décoché : Echo passe mais n'envoie rien (pause vacances)." checked={p.actif} onChange={(v) => setP({ ...p, actif: v })} />
            <div className="field">
              <label>Jours d&apos;envoi</label>
              <div className="days" role="group" aria-label="Jours d'envoi">
                {JOURS.map(([k, s, l]) => (
                  <button key={k} type="button" className={`day${p.jours.includes(k) ? " on" : ""}`} aria-pressed={p.jours.includes(k)} title={l} onClick={() => toggleJour(k)}>{s}<span className="day-l">{l.slice(0, 3)}</span></button>
                ))}
                {p.jours.map((j) => <input key={j} type="hidden" name="jours" value={j} />)}
              </div>
              <div className="hint">Echo écrit {joursTxt}.</div>
            </div>
            <div className="fields three">
              <Txt name="heure" label="Heure indicative" value={p.heure} type="time" onChange={(v) => setP({ ...p, heure: v })} hint="Affichée au tableau de bord." />
              <Sel name="fuseau" label="Fuseau horaire" value={p.fuseau} opts={FUSEAUX} onChange={(v) => setP({ ...p, fuseau: v })} />
              <Sel name="jour_recap" label="Récap de la semaine" value={p.jour_recap} opts={[...JOURS.map(([k, , l]) => [k, l] as [string, string]), ["non", "Pas de récap"]]} onChange={(v) => setP({ ...p, jour_recap: v })} hint="Ajoute « La semaine en bref » ce jour-là." />
            </div>
            <Switch name="envoyer_si_vide" label="Envoyer un mail court même sans nouveauté" hint="Sinon, pas de mail les jours calmes." checked={p.envoyer_si_vide} onChange={(v) => setP({ ...p, envoyer_si_vide: v })} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🔎</span><div><h2>Collecte</h2><p className="muted">Ce qu&apos;Echo va chercher chaque matin.</p></div></header>
            <div className="fields two">
              <Num name="fraicheur_heures" label="Fraîcheur des articles" unit="h" value={c.fraicheur_heures} min={6} max={240} step={6} onChange={(v) => setC({ ...c, fraicheur_heures: v })} hint="Plus ancien = écarté. 30 h couvre la veille entière." />
              <Num name="fraicheur_lundi_heures" label="Fraîcheur le lundi" unit="h" value={c.fraicheur_lundi_heures} min={6} max={240} step={6} onChange={(v) => setC({ ...c, fraicheur_lundi_heures: v })} hint="Plus large pour rattraper le week-end." />
              <Num name="articles_par_theme" label="Articles collectés par thème" unit="max" value={c.articles_par_theme} min={1} max={50} onChange={(v) => setC({ ...c, articles_par_theme: v })} hint="Au-delà, Echo garde les plus récents." />
              <Num name="recherches_web_max" label="Recherches web par édition" unit="max" value={c.recherches_web_max} min={0} max={100} step={5} onChange={(v) => setC({ ...c, recherches_web_max: v })} hint="Budget pour les thèmes sans flux RSS." />
            </div>
            <Switch name="recherche_web" label="Recherche web pour les thèmes sans flux RSS" hint="Décoché : seuls les thèmes avec flux sont couverts." checked={c.recherche_web} onChange={(v) => setC({ ...c, recherche_web: v })} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🎯</span><div><h2>Analyse et sélection</h2><p className="muted">Comment Echo trie. Le détail est dans « Consignes à Claude ».</p></div></header>
            <div className="field">
              <label htmlFor="score_min">Note minimale pour être retenu <span className={`tag ${a.score_min >= 4 ? "ok" : a.score_min === 3 ? "warn" : ""}`} style={{ marginLeft: 8 }}>{exigence}</span></label>
              <div className="score">
                {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={`score-btn${a.score_min === n ? " on" : ""}${n < a.score_min ? " under" : ""}`} aria-pressed={a.score_min === n} onClick={() => setA({ ...a, score_min: n })}>{n}</button>)}
                <input type="hidden" name="score_min" value={a.score_min} />
              </div>
              <div className="hint">1 = simple information · 3 = utile au métier · 5 = change une décision des dirigeants. Montez pour un bulletin plus court.</div>
            </div>
            <div className="fields three">
              <Num name="max_articles" label="Articles max par mail" unit="art." value={a.max_articles} min={1} max={60} onChange={(v) => setA({ ...a, max_articles: v })} hint="Plafond après tri par priorité puis note." />
              <Num name="anti_repetition_jours" label="Anti-répétition" unit="j" value={a.anti_repetition_jours} min={1} max={60} onChange={(v) => setA({ ...a, anti_repetition_jours: v })} hint="Un sujet déjà envoyé n'est pas renvoyé dans ce délai." />
              <Num name="anti_repetition_recap_jours" label="Anti-répétition, jour du récap" unit="j" value={a.anti_repetition_recap_jours} min={1} max={90} onChange={(v) => setA({ ...a, anti_repetition_recap_jours: v })} hint="Plus long pour couvrir la semaine." />
            </div>
            <Switch name="essentiel_du_jour" label="Rédiger « L'essentiel du jour »" hint="3 à 5 points en tête de mail, façon résumé de direction." checked={a.essentiel_du_jour} onChange={(v) => setA({ ...a, essentiel_du_jour: v })} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🔔</span><div><h2>Alertes et tests</h2><p className="muted">Où Echo prévient en cas d&apos;échec.</p></div></header>
            <div className="fields two"><Txt name="alerte_email" label="Adresse d'alerte" value={alerte} type="email" onChange={setAlerte} hint="Reçoit les échecs et les éditions de test par défaut." /></div>
          </section>
        </div>

        <aside className="reg-side">
          <div className="card resume">
            <div className="resume-t">Ce que ça donne</div>
            <ul>
              <li><strong>{e.nom || "Votre entreprise"}</strong>{e.secteur ? `, ${e.secteur.toLowerCase()}` : ""} · veille en {LANGUES.find((l) => l[0] === e.langue)?.[1].toLowerCase() ?? e.langue}, ciblée {PAYS.find((x) => x[0] === e.pays)?.[1] ?? e.pays}.</li>
              <li>{p.actif ? <>Édition <strong>{joursTxt}</strong> vers {heureTache}{p.jour_recap !== "non" ? `, récap le ${NOMJ[p.jour_recap]}` : ", sans récap"}.</> : <span style={{ color: "var(--warn)" }}><strong>Agent en pause</strong> : aucune édition ne part.</span>}</li>
              <li>Articles de moins de <strong>{c.fraicheur_heures} h</strong> ({c.fraicheur_lundi_heures} h le lundi), {c.articles_par_theme} par thème au plus{c.recherche_web ? `, ${c.recherches_web_max} recherches web` : ", sans recherche web"}.</li>
              <li>Retenus à partir de la note <strong>{a.score_min}/5</strong> ({exigence}), <strong>{a.max_articles}</strong> articles max, pas de répétition sous {a.anti_repetition_jours} j.</li>
              <li>{a.essentiel_du_jour ? "Avec « L'essentiel du jour »" : "Sans « L'essentiel du jour »"}{p.envoyer_si_vide ? ", mail envoyé même sans nouveauté" : ", pas de mail les jours calmes"}.</li>
              <li>Alertes à <strong>{alerte || "—"}</strong>.</li>
            </ul>
            <button className="btn p" type="submit" style={{ width: "100%" }}>Enregistrer dans le brouillon</button>
            <div className="hint" style={{ textAlign: "center" }}>Puis « Publier » dans la barre du haut.</div>
          </div>
        </aside>
      </div>
      <div className="row savebar monly"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Puis « Publier » dans la barre du haut.</span></div>
    </form>
  );
}

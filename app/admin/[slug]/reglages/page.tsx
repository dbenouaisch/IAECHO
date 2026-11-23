import { listVersions, published, tenantBySlug, working } from "@/lib/config";
import { restore, saveReglages } from "../../actions";

export const dynamic = "force-dynamic";

const JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];
const POLICES = ["Arial", "Raleway", "Open Sans", "Poppins", "Roboto", "Lato", "Montserrat", "Inter", "Georgia", "Merriweather"];
const LANGUES = [["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["de", "Allemand"], ["it", "Italien"], ["pt", "Portugais"], ["nl", "Néerlandais"]];
const PAYS = [["FR", "France"], ["BE", "Belgique"], ["CH", "Suisse"], ["LU", "Luxembourg"], ["CA", "Canada"], ["GB", "Royaume-Uni"], ["US", "États-Unis"], ["ES", "Espagne"], ["DE", "Allemagne"], ["IT", "Italie"]];
const FUSEAUX = ["Europe/Paris", "Europe/Brussels", "Europe/Zurich", "Europe/London", "America/Montreal", "America/New_York", "Africa/Casablanca", "Asia/Dubai"];
const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const hex = (c: unknown, d: string) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : d);

export default async function Reglages({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const [{ v }, pub, versions] = await Promise.all([working(t.id), published(t.id), listVersions(t.id)]);
  const c = v?.data ?? {};
  const e = c.entreprise ?? {}, i = c.identite ?? {}, p = c.planning ?? {}, co = c.collecte ?? {}, a = c.analyse ?? {};
  const T = (name: string, label: string, val: unknown, type = "text", hint?: string, extra?: Record<string, unknown>) => (
    <div><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} defaultValue={val == null ? "" : String(val)} {...extra} />{hint && <div className="hint">{hint}</div>}</div>
  );
  const N = (name: string, label: string, val: unknown, d: number, hint: string, min = 1, max = 999) => T(name, label, val ?? d, "number", hint, { min, max });
  const C = (name: string, label: string, val: unknown, hint?: string) => (
    <div><label className="check"><input type="checkbox" name={name} defaultChecked={!!val} /> {label}</label>{hint && <div className="hint" style={{ marginLeft: 30 }}>{hint}</div>}</div>
  );
  const S = (name: string, label: string, val: string, opts: [string, string][] | string[], hint?: string) => (
    <div><label htmlFor={name}>{label}</label><select id={name} name={name} defaultValue={val}>{opts.map((o) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>{hint && <div className="hint">{hint}</div>}</div>
  );
  const K = (name: string, label: string, val: unknown, d: string, hint: string) => (
    <div><label htmlFor={name}>{label}</label><div className="row" style={{ gap: 8, flexWrap: "nowrap" }}><input id={name} name={name} type="color" defaultValue={hex(val, d)} style={{ width: 54, minHeight: 44, padding: 2 }} /><span className="muted" style={{ fontFamily: "monospace" }}>{hex(val, d)}</span></div><div className="hint">{hint}</div></div>
  );
  const acc = hex(i.couleur_accent, "#FF6701"), ban = hex(i.couleur_bandeau, "#30395C"), txt = hex(i.couleur_texte, "#3B495B"), tit = hex(i.couleur_titre, "#212121");

  return (
    <>
    <form action={saveReglages} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Réglages et identité</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>Tout ce qui définit l&apos;agent de veille, hors thèmes, destinataires et consignes qui ont leur propre page. Les modifications vont dans un brouillon : rien ne change pour les éditions tant qu&apos;il n&apos;est pas publié.</p>

      <section className="card"><h2>Entreprise</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>Sert à Claude pour cibler la collecte (langue, pays) et à personnaliser le mail.</p>
        <div className="grid" style={{ marginTop: 14 }}>
          {T("entreprise_nom", "Nom", e.nom, "text", "Apparaît dans le bandeau du mail et dans « Enjeu pour … ».", { required: true })}
          {T("entreprise_site", "Site web", e.site, "url", "Permet à Claude de repérer l'entreprise dans la presse.")}
          {T("entreprise_secteur", "Secteur d'activité", e.secteur, "text", "En quelques mots : « Audioprothèse », « Cabinet d'expertise comptable »…")}
          {S("langue", "Langue des recherches et du mail", e.langue ?? "fr", LANGUES as [string, string][])}
          {S("pays", "Pays ciblé", e.pays ?? "FR", PAYS as [string, string][], "Oriente la recherche web vers l'actualité de ce pays.")}
        </div>
      </section>

      <section className="card"><h2>Identité du mail</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>La charte appliquée à chaque bulletin. L&apos;aperçu se met à jour après enregistrement.</p>
        <div className="grid" style={{ marginTop: 14 }}>
          {T("nom_agent", "Nom de l'agent", i.nom_agent ?? "Echo", "text", "Le nom qui signe le bulletin (ex. Echo, Vigie, Radar).")}
          {T("sous_titre", "Sous-titre", i.sous_titre, "text", "Sous le nom, dans le bandeau : « Veille techno et marché ».")}
          {T("objet", "Objet du mail", i.objet ?? "{nom_agent} | Veille {entreprise} du {date}", "text", "Variables : {nom_agent}, {entreprise}, {date}, {prenom}.")}
          {T("url_logo", "Logo (adresse https d'une image PNG)", i.url_logo, "url", "Vide : le nom de l'entreprise s'affiche en texte. Hauteur conseillée : 30 à 40 px.")}
        </div>
        <div className="grid" style={{ marginTop: 14 }}>
          {K("couleur_bandeau", "Couleur du bandeau", i.couleur_bandeau, "#30395C", "Fond de l'en-tête, du pied et de « La semaine en bref ».")}
          {K("couleur_accent", "Couleur d'accent", i.couleur_accent, "#FF6701", "Nom de l'agent, titres de thèmes, boutons, filets.")}
          {K("couleur_titre", "Couleur des titres d'articles", i.couleur_titre, "#212121", "")}
          {K("couleur_texte", "Couleur du texte", i.couleur_texte, "#3B495B", "")}
          {S("police_titres", "Police des titres", i.police_titres ?? "Arial", POLICES, "Chargée depuis Google Fonts si ce n'est pas Arial ou Georgia.")}
          {S("police_texte", "Police du texte", i.police_texte ?? "Arial", POLICES)}
        </div>
        <div style={{ marginTop: 16, borderRadius: 12, overflow: "hidden", border: "1px solid #E3E6ED", maxWidth: 560 }}>
          <div style={{ background: ban, color: "#fff", padding: "14px 18px", borderBottom: `4px solid ${acc}`, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: `${i.police_titres ?? "Arial"},Arial` }}>
            <div style={{ fontWeight: 800, fontSize: 18 }}>{e.nom || "Votre entreprise"}</div><div style={{ fontWeight: 800, fontSize: 20, color: acc }}>{i.nom_agent ?? "Echo"}</div>
          </div>
          <div style={{ padding: "14px 18px", fontFamily: `${i.police_texte ?? "Arial"},Arial`, color: txt, fontSize: 14, lineHeight: 1.5 }}>
            <div style={{ color: acc, fontWeight: 800, fontFamily: `${i.police_titres ?? "Arial"},Arial`, textTransform: "uppercase", fontSize: 13, letterSpacing: ".6px", borderBottom: `2px solid ${acc}`, paddingBottom: 4, marginBottom: 8 }}>Thème d&apos;exemple</div>
            <div style={{ color: tit, fontWeight: 700, fontSize: 16, fontFamily: `${i.police_titres ?? "Arial"},Arial` }}>Titre d&apos;un article</div>
            <div>Résumé en deux phrases, rédigé par Claude, dans la couleur du texte.</div>
            <span style={{ display: "inline-block", marginTop: 8, background: acc, color: "#fff", padding: "6px 12px", borderRadius: 6, fontWeight: 700, fontSize: 13 }}>Lire l&apos;article</span>
          </div>
        </div>
      </section>

      <section className="card"><h2>Planning</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>Quand Echo écrit. L&apos;heure d&apos;envoi réelle est celle de la tâche planifiée dans Claude (7 h 50) ; l&apos;heure ci-dessous sert au tableau de bord.</p>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
          {C("actif", "Agent actif", p.actif !== false, "Décoché : Echo passe quand même mais n'envoie rien (pause vacances, par exemple).")}
          <div><label>Jours d&apos;envoi</label><div className="row" style={{ marginTop: 4 }}>{JOURS.map(([k, l]) => (<label key={k} className="check"><input type="checkbox" name="jours" value={k} defaultChecked={(p.jours ?? ["lun", "mar", "mer", "jeu", "ven"]).includes(k)} /> {l}</label>))}</div></div>
          <div className="grid">
            {T("heure", "Heure d'envoi indicative", p.heure ?? "07:50", "time")}
            {S("fuseau", "Fuseau horaire", p.fuseau ?? "Europe/Paris", FUSEAUX)}
            {S("jour_recap", "Jour du récap de la semaine", p.jour_recap ?? "ven", [...(JOURS as [string, string][]), ["non", "Pas de récap"]], "Ce jour-là, le mail ajoute « La semaine en bref » : tendances et échéances.")}
          </div>
          {C("envoyer_si_vide", "Envoyer un mail court même quand rien n'est retenu", p.envoyer_si_vide, "Sinon, aucun mail les jours sans nouveauté (les lecteurs savent alors qu'il n'y a rien à lire).")}
        </div>
      </section>

      <section className="card"><h2>Collecte</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>Ce qu&apos;Echo va chercher chaque matin.</p>
        <div className="grid" style={{ marginTop: 14 }}>
          {N("fraicheur_heures", "Fraîcheur des articles (heures)", co.fraicheur_heures, 30, "Un article plus ancien est écarté. 30 h couvre la veille complète.", 6, 240)}
          {N("fraicheur_lundi_heures", "Fraîcheur le lundi (heures)", co.fraicheur_lundi_heures, 78, "Plus large pour rattraper le week-end.", 6, 240)}
          {N("articles_par_theme", "Articles collectés par thème (max)", co.articles_par_theme, 10, "Au-delà, Echo garde les plus récents.", 1, 50)}
          {N("recherches_web_max", "Recherches web par édition (max)", co.recherches_web_max, 30, "Budget pour les thèmes sans flux RSS. Les thèmes en priorité haute passent d'abord.", 0, 100)}
        </div>
        <div style={{ marginTop: 12 }}>{C("recherche_web", "Recherche web pour les thèmes sans flux RSS", co.recherche_web !== false, "Décoché : seuls les thèmes avec flux RSS sont couverts.")}</div>
      </section>

      <section className="card"><h2>Analyse et sélection</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>Comment Echo trie ce qu&apos;il a collecté. Les consignes détaillées sont dans « Consignes à Claude ».</p>
        <div className="grid" style={{ marginTop: 14 }}>
          {N("score_min", "Note minimale pour être retenu (1 à 5)", a.score_min, 3, "5 = change une décision des dirigeants. Montez à 4 pour un bulletin plus court et plus exigeant.", 1, 5)}
          {N("max_articles", "Articles max par mail", a.max_articles, 15, "Plafond par édition, après tri par priorité du thème puis note.", 1, 60)}
          {N("anti_repetition_jours", "Anti-répétition (jours)", a.anti_repetition_jours, 3, "Un sujet déjà envoyé dans ce délai n'est pas renvoyé, sauf élément nouveau.", 1, 60)}
          {N("anti_repetition_recap_jours", "Anti-répétition le jour du récap (jours)", a.anti_repetition_recap_jours, 7, "Plus long le jour du récap, pour couvrir la semaine.", 1, 90)}
        </div>
        <div style={{ marginTop: 12 }}>{C("essentiel_du_jour", "Rédiger « L'essentiel du jour »", a.essentiel_du_jour !== false, "3 à 5 points en tête de mail, façon résumé de direction.")}</div>
      </section>

      <section className="card"><h2>Alertes et tests</h2>
        <div className="grid" style={{ marginTop: 14 }}>{T("alerte_email", "Adresse d'alerte", c.alertes?.email, "email", "Reçoit un mail en cas d'échec, et les éditions de test par défaut.")}</div>
      </section>
      <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Rien ne change pour les éditions tant que le brouillon n&apos;est pas publié.</span></div>
    </form>

    <section className="card">
      <h2>Versions de la configuration</h2>
      <p className="muted">Chaque publication crée une version. Restaurer une version la recopie dans un brouillon, à vérifier puis publier. Version en service : {pub ? `v${pub.version}` : "aucune"}.</p>
      <div className="scroll"><table className="cards"><thead><tr><th>Version</th><th>Statut</th><th>Date</th><th>Note</th><th></th></tr></thead>
        <tbody>{versions.map((x) => (
          <tr key={x.id}><td data-label="Version" data-titre="">v{x.version}</td><td data-label="Statut" data-badge=""><span className={`tag ${x.statut === "publie" ? "ok" : x.statut === "brouillon" ? "warn" : ""}`}>{x.statut === "publie" ? "Publiée" : x.statut === "brouillon" ? "Brouillon" : "Archivée"}</span></td>
            <td data-label="Date">{fmt(x.created_at)}</td><td data-label="Note" data-wide="" className="muted">{x.note}</td>
            <td data-label="" data-actions="">{x.statut === "archive" && (<form action={restore}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={x.version} /><button className="btn s" type="submit">Restaurer</button></form>)}</td></tr>
        ))}</tbody></table></div>
    </section>
    </>
  );
}

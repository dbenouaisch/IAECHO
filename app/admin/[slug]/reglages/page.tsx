import { tenantBySlug, working } from "@/lib/config";
import { saveReglages } from "../../actions";

export const dynamic = "force-dynamic";

const JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];
const POLICES = ["Arial", "Raleway", "Open Sans", "Poppins", "Roboto", "Lato", "Montserrat", "Georgia"];

export default async function Reglages({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const c = v?.data ?? {};
  const e = c.entreprise ?? {}, i = c.identite ?? {}, p = c.planning ?? {}, co = c.collecte ?? {}, a = c.analyse ?? {};
  const T = (name: string, label: string, val: unknown, type = "text", hint?: string) => (
    <div><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} defaultValue={val == null ? "" : String(val)} />{hint && <div className="muted" style={{ marginTop: 4 }}>{hint}</div>}</div>
  );
  const C = (name: string, label: string, val: unknown) => (
    <label className="check"><input type="checkbox" name={name} defaultChecked={!!val} /> {label}</label>
  );
  const P = (name: string, label: string, val: string) => (
    <div><label htmlFor={name}>{label}</label><select id={name} name={name} defaultValue={val}>{POLICES.map((x) => <option key={x}>{x}</option>)}</select></div>
  );
  return (
    <form action={saveReglages} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Réglages et identité</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>

      <section className="card"><h2>Entreprise</h2><div className="grid" style={{ marginTop: 14 }}>
        {T("entreprise_nom", "Nom", e.nom)}{T("entreprise_site", "Site web", e.site, "url")}{T("entreprise_secteur", "Secteur", e.secteur)}
        {T("langue", "Langue", e.langue ?? "fr")}{T("pays", "Pays", e.pays ?? "FR")}
      </div></section>

      <section className="card"><h2>Identité du mail</h2><div className="grid" style={{ marginTop: 14 }}>
        {T("nom_agent", "Nom de l'agent", i.nom_agent ?? "Echo")}{T("sous_titre", "Sous-titre", i.sous_titre)}
        {T("objet", "Objet du mail", i.objet, "text", "Variables : {nom_agent}, {entreprise}, {date}, {prenom}")}
        {T("url_logo", "Logo (URL d'un PNG)", i.url_logo, "url", "Vide = nom de l'entreprise en texte")}
        {T("couleur_accent", "Couleur d'accent", i.couleur_accent ?? "#FF6701")}{T("couleur_bandeau", "Couleur du bandeau", i.couleur_bandeau ?? "#30395C")}
        {T("couleur_texte", "Couleur du texte", i.couleur_texte ?? "#3B495B")}{T("couleur_titre", "Couleur des titres d'articles", i.couleur_titre ?? "#212121")}
        {P("police_titres", "Police des titres", i.police_titres ?? "Arial")}{P("police_texte", "Police du texte", i.police_texte ?? "Arial")}
      </div>
        <div style={{ marginTop: 16, borderRadius: 10, overflow: "hidden", border: "1px solid #E3E6ED", maxWidth: 520 }}>
          <div style={{ background: i.couleur_bandeau ?? "#30395C", color: "#fff", padding: "14px 18px", fontFamily: `${i.police_titres ?? "Arial"},Arial` }}>
            <div style={{ fontWeight: 800, fontSize: 18 }}>{e.nom}</div><div style={{ fontSize: 13 }}>{i.nom_agent ?? "Echo"} · {i.sous_titre}</div>
          </div>
          <div style={{ padding: "12px 18px", fontFamily: `${i.police_texte ?? "Arial"},Arial`, color: i.couleur_texte ?? "#3B495B", fontSize: 14 }}>
            <div style={{ color: i.couleur_accent ?? "#FF6701", fontWeight: 800, fontFamily: `${i.police_titres ?? "Arial"},Arial` }}>L&apos;essentiel du jour</div>
            Aperçu des couleurs enregistrées (rechargez après enregistrement).
          </div>
        </div>
      </section>

      <section className="card"><h2>Planning</h2>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          {C("actif", "Agent actif (décoché = pause, aucune édition réelle)", p.actif !== false)}
          <div className="row">{JOURS.map(([k, l]) => (<label key={k} className="check"><input type="checkbox" name="jours" value={k} defaultChecked={(p.jours ?? []).includes(k)} /> {l}</label>))}</div>
          <div className="grid">
            {T("heure", "Heure d'envoi indicative", p.heure ?? "08:00", "text", "L'heure réelle est celle de la tâche planifiée Claude.")}
            <div><label htmlFor="jour_recap">Jour du récap de la semaine</label><select id="jour_recap" name="jour_recap" defaultValue={p.jour_recap ?? "ven"}>{JOURS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="non">Pas de récap</option></select></div>
          </div>
          {C("envoyer_si_vide", "Envoyer un mail court même quand rien n'est retenu", p.envoyer_si_vide)}
        </div>
      </section>

      <section className="card"><h2>Collecte et analyse</h2><div className="grid" style={{ marginTop: 14 }}>
        {T("fraicheur_heures", "Fraîcheur (heures)", co.fraicheur_heures ?? 30, "number")}{T("fraicheur_lundi_heures", "Fraîcheur le lundi (heures)", co.fraicheur_lundi_heures ?? 78, "number")}
        {T("articles_par_theme", "Articles par thème", co.articles_par_theme ?? 10, "number")}{T("recherches_web_max", "Recherches web max par édition", co.recherches_web_max ?? 30, "number")}
        {T("score_min", "Note minimale (1 à 5)", a.score_min ?? 3, "number")}{T("max_articles", "Articles max par mail", a.max_articles ?? 15, "number")}
        {T("anti_repetition_jours", "Anti-répétition (jours)", a.anti_repetition_jours ?? 3, "number")}{T("anti_repetition_recap_jours", "Anti-répétition le jour du récap (jours)", a.anti_repetition_recap_jours ?? 7, "number")}
      </div>
        <div className="row" style={{ marginTop: 12 }}>{C("recherche_web", "Recherche web pour les thèmes sans flux RSS", co.recherche_web !== false)}{C("essentiel_du_jour", "Rédiger « L'essentiel du jour »", a.essentiel_du_jour !== false)}</div>
      </section>

      <section className="card"><h2>Alertes</h2><div className="grid" style={{ marginTop: 14 }}>{T("alerte_email", "Adresse d'alerte en cas d'échec", c.alertes?.email, "email")}</div></section>
      <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Rien ne change pour les éditions tant que le brouillon n&apos;est pas publié.</span></div>
    </form>
  );
}

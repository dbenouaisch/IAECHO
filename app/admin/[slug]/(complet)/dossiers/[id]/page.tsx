import Link from "next/link";
import { notFound } from "next/navigation";
import { published, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import { vue } from "@/lib/themes";
import { aujourdhui, cleEcheance, etapes, themesDossiers, unDossier } from "@/lib/decision";
import { ajouterEtape, echeanceDossier, positionDossier, reglagesDossier, statutDossier } from "../../../../actions";
import { dateCourte, dateLongue, ecart, fmt, jourNum, libelleJ, moisC, tonJ } from "../temps";

export const dynamic = "force-dynamic";

const STATUT: Record<string, [string, string]> = { ouvert: ["ok", "En cours"], propose: ["prop", "Proposé par Echo"], clos: ["neutre", "Clos"], refuse: ["neutre", "Refusé"] };
const PRIO = [
  { v: "haute", l: "Prioritaire", aide: "Suivi en premier chaque matin, signalé d'un point dans l'agenda du mail." },
  { v: "normale", l: "Normale", aide: "Suivi chaque matin, dans la limite des recherches prévues." },
  { v: "basse", l: "Veille légère", aide: "Suivi seulement s'il reste des recherches ; ses articles arrivent quand même." },
] as const;

type Art = { titre: string; url: string | null; source: string | null; jour: string };
type Ligne = { date: string; type: "etape" | "article"; texte: string; url: string | null; source?: string | null };

export default async function Dossier({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const d = await unDossier(t.id, Number(id));
  if (!d) notFound();
  const base = `/admin/${slug}/dossiers`;
  const auj = aujourdhui();
  const [et, arts, cfgP] = await Promise.all([
    etapes(d.id, 80),
    sql()`SELECT titre, url, source, to_char(date_envoi AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour FROM historique WHERE dossier_id = ${d.id} ORDER BY date_envoi DESC LIMIT 40` as unknown as Promise<Art[]>,
    published(t.id),
  ]);
  const cfg = cfgP?.data ?? {};
  const themesCfg = vue(cfg).themes;
  const td = (await themesDossiers(t.id, cfg)).get(Number(d.id));
  const noms = td?.noms ?? [];

  // Chronologie : faits du dossier et articles envoyés, du plus récent au plus ancien, regroupés par jour.
  const vus = new Set(et.map((e) => (e.url ?? "").toLowerCase()).filter(Boolean));
  const lignes: Ligne[] = [
    ...et.map((e) => ({ date: e.date, type: "etape" as const, texte: e.texte, url: e.url })),
    ...arts.filter((a) => !a.url || !vus.has(a.url.toLowerCase())).map((a) => ({ date: a.jour, type: "article" as const, texte: a.titre, url: a.url, source: a.source })),
  ].sort((a, b) => b.date.localeCompare(a.date) || (a.type === "etape" ? -1 : 1));
  const jours = [...new Set(lignes.map((l) => l.date))];

  const ech = [...(d.echeances ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const avenir = ech.filter((e) => e.date >= auj);
  const passees = ech.filter((e) => e.date < auj).reverse();
  const [tonS, libS] = STATUT[d.statut] ?? STATUT.ouvert;
  const cache = (extra: Record<string, string | number> = {}) => (
    <>
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={d.id} />
      {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    </>
  );

  return (
    <>
      <nav className="dos-fil" aria-label="Fil d'Ariane"><Link href={base}>← Dossiers suivis</Link></nav>

      <header className="dos-tete">
        <div className="dos-tete-l">
          <div className="dos-badges">
            <span className={`ed-statut ${tonS}`}>{libS}</span>
            {d.priorite !== "normale" && <span className={`dos-prio ${d.priorite}`}>{d.priorite === "haute" ? "Prioritaire" : "Veille légère"}</span>}
            {noms.map((n) => <span key={n} className="dos-chip">{n}</span>)}
          </div>
          <h1>{d.nom}</h1>
          {d.description && <p className="dos-desc">{d.description}</p>}
        </div>
      </header>

      {sp.ok && <p className="dos-flash ok" role="status">{sp.ok === "position" ? "Position enregistrée : Echo en tiendra compte dès la prochaine édition." : "Modifications enregistrées."}</p>}
      {sp.erreur && <p className="dos-flash ko" role="alert">{sp.erreur}</p>}

      {d.statut === "propose" && (
        <section className="dos-prop seul">
          <div className="dos-prop-h">
            <span className="dos-prop-ico" aria-hidden="true">✦</span>
            <div><h2>Echo propose de suivre ce dossier</h2><p className="muted">Accepté, il entre dans l&apos;agenda du mail et le récap de la semaine. Refusé, Echo ne le propose plus.</p></div>
          </div>
          <div className="dos-prop-a">
            <form action={statutDossier}>{cache({ statut: "ouvert" })}<button className="btn p" type="submit">Suivre ce dossier</button></form>
            <form action={statutDossier}>{cache({ statut: "refuse" })}<button className="btn" type="submit">Refuser</button></form>
          </div>
        </section>
      )}

      <div className="dos-cols">
        <div className="dos-main">
          <section className="card dos-bloc" aria-labelledby="etat-t">
            <div className="dos-sec-h"><h2 id="etat-t">Où en est-on</h2><span className="muted">mis à jour le {fmt(d.updated_at)}</span></div>
            <p className="dos-etat-g">{d.etat || d.description || "Echo écrira l'état du dossier à sa prochaine étape."}</p>
          </section>

          <section className="card dos-bloc dos-jeu" aria-labelledby="jeu-t">
            <div className="dos-sec-h"><h2 id="jeu-t">Ce qui se joue pour vous</h2><span className="muted">rédigé par Echo</span></div>
            {d.enjeu ? <p className="dos-enjeu-g">{d.enjeu}</p> : <p className="muted" style={{ margin: 0 }}>Echo rédigera l&apos;enjeu et les scénarios à la prochaine édition.</p>}
            {d.scenarios?.length > 0 && (
              <ul className="dos-scen">
                {d.scenarios.map((s, i) => <li key={i}><span className="cas">{s.cas}</span><span>{s.consequence}</span></li>)}
              </ul>
            )}
          </section>

          <section id="chronologie" className="card dos-bloc" aria-labelledby="chrono-t">
            <div className="dos-sec-h"><h2 id="chrono-t">Chronologie</h2><span className="muted">{et.length} fait{et.length > 1 ? "s" : ""}{arts.length ? ` · ${arts.length} article${arts.length > 1 ? "s" : ""} envoyé${arts.length > 1 ? "s" : ""}` : ""}</span></div>
            {jours.length ? (
              <ol className="dos-chrono">
                {jours.map((j) => (
                  <li key={j}>
                    <span className="dos-date" aria-hidden="true"><span className="j">{jourNum(j)}</span><span className="m">{moisC(j)}</span></span>
                    <div className="dos-chrono-c">
                      <span className="sr">{dateLongue(j)}</span>
                      {lignes.filter((l) => l.date === j).map((l, k) => (
                        <div key={k} className={`dos-fait ${l.type}`}>
                          {l.type === "article" && <span className="dos-fait-t">Article envoyé</span>}
                          <span>{l.type === "article" && l.url ? <a href={l.url} target="_blank" rel="noreferrer">{l.texte}</a> : l.texte}</span>
                          {l.type === "etape" && l.url && <a className="dos-src" href={l.url} target="_blank" rel="noreferrer">source ↗</a>}
                          {l.type === "article" && l.source && <span className="muted"> · {l.source}</span>}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="muted" style={{ margin: 0 }}>Aucun fait pour l&apos;instant : Echo les ajoute au fil des éditions.</p>}
            <details className="dos-ajout">
              <summary><span className="dos-plus" aria-hidden="true">+</span> Ajouter un fait</summary>
              <form action={ajouterEtape} className="dos-ajout-f">
                {cache()}
                <div className="field" style={{ flex: "1 1 100%" }}><label htmlFor="texte">Ce qui s&apos;est passé</label><input id="texte" name="texte" type="text" required placeholder="Rendez-vous avec le syndicat, réponse du ministère…" /></div>
                <div className="field"><label htmlFor="date">Date</label><input id="date" name="date" type="date" defaultValue={auj} /></div>
                <div className="field" style={{ flex: "1 1 220px" }}><label htmlFor="url">Lien (facultatif)</label><input id="url" name="url" type="url" placeholder="https://" /></div>
                <button className="btn p" type="submit">Ajouter</button>
              </form>
            </details>
          </section>
        </div>

        <aside className="dos-side">
          <section id="echeances" className="card dos-bloc" aria-labelledby="ech-t">
            <div className="dos-sec-h"><h2 id="ech-t">Échéances</h2></div>
            {avenir.length ? (
              <ul className="dos-ech">
                {avenir.map((e) => { const j = ecart(e.date, auj); return (
                  <li key={cleEcheance(e)}>
                    <span className={`dos-j ${tonJ(j)}`}>{libelleJ(j)}</span>
                    <div className="dos-ech-c"><strong>{dateCourte(e.date)}</strong><span>{e.libelle}</span>{e.source === "console" && <span className="muted">ajoutée par vous</span>}</div>
                    <form action={echeanceDossier}>{cache({ retirer: cleEcheance(e) })}<button className="dos-x" type="submit" aria-label={`Retirer l'échéance du ${dateCourte(e.date)}`} title="Retirer">×</button></form>
                  </li>
                ); })}
              </ul>
            ) : <p className="muted" style={{ margin: 0 }}>Aucune échéance connue.</p>}
            {passees.length > 0 && (
              <details className="dos-passees"><summary>{passees.length} échéance{passees.length > 1 ? "s" : ""} passée{passees.length > 1 ? "s" : ""}</summary>
                <ul className="dos-ech passe">{passees.map((e) => <li key={cleEcheance(e)}><span className="dos-j neutre">{libelleJ(ecart(e.date, auj))}</span><div className="dos-ech-c"><strong>{dateCourte(e.date)}</strong><span>{e.libelle}</span></div></li>)}</ul>
              </details>
            )}
            <form action={echeanceDossier} className="dos-ech-f">
              {cache()}
              <input name="date" type="date" required aria-label="Date de l'échéance" />
              <input name="libelle" type="text" required placeholder="Vote, décision, clôture…" aria-label="Libellé de l'échéance" />
              <button className="btn s" type="submit">Ajouter</button>
            </form>
            <p className="hint" style={{ margin: 0 }}>Echo met à jour les échéances qu&apos;il trouve ; celles que vous ajoutez ne sont jamais effacées.</p>
          </section>

          <section id="position" className="card dos-bloc dos-position" aria-labelledby="pos-t">
            <div className="dos-sec-h"><h2 id="pos-t">Notre position</h2>{d.position_maj && <span className="muted">le {fmt(d.position_maj)}</span>}</div>
            <form action={positionDossier} className="dos-pos-f">
              {cache()}
              <textarea name="position" rows={4} defaultValue={d.position ?? ""} placeholder="Ce que vous avez décidé ou défendez : « On soutient la création de l'Ordre », « Renégocier ReSound avant la clôture »." aria-label="Notre position" />
              <div className="row between" style={{ alignItems: "center" }}><span className="hint" style={{ margin: 0 }}>Echo en tient compte dans ses recommandations, sans la répéter dans le mail.</span><button className="btn s p" type="submit">Enregistrer</button></div>
            </form>
          </section>

          <details className="card dos-reglages">
            <summary><div><h2>Réglages</h2><span className="muted">Nom, description, priorité, thèmes</span></div><span className="dos-chev" aria-hidden="true">▾</span></summary>
            <form action={reglagesDossier} className="dos-reg">
              {cache()}
              <div className="field"><label htmlFor="r-nom">Nom</label><input id="r-nom" name="nom" type="text" defaultValue={d.nom} required /></div>
              <div className="field"><label htmlFor="r-desc">Pourquoi il compte</label><textarea id="r-desc" name="description" rows={3} defaultValue={d.description ?? ""} /></div>
              <fieldset className="dos-seg">
                <legend>Priorité</legend>
                {PRIO.map((p) => (
                  <label key={p.v}><input type="radio" name="priorite" value={p.v} defaultChecked={d.priorite === p.v} /><span><strong>{p.l}</strong><small>{p.aide}</small></span></label>
                ))}
              </fieldset>
              <fieldset className="dos-themes">
                <legend>Thèmes</legend>
                {themesCfg.map((x) => <label key={x.id}><input type="checkbox" name="themes" value={x.id} defaultChecked={!!td?.choisis && noms.includes(x.nom)} />{x.nom}</label>)}
                <p className="hint" style={{ margin: 0 }}>{td?.choisis ? "Seuls les lecteurs de ces thèmes voient ce dossier." : noms.length ? `Aucun coché : déduit des articles (${noms.join(", ")}).` : "Aucun coché : visible par tous les lecteurs."}</p>
              </fieldset>
              <div><button className="btn p" type="submit">Enregistrer les réglages</button></div>
            </form>
          </details>

          {(d.statut === "ouvert" || d.statut === "clos" || d.statut === "refuse") && (
            <form action={statutDossier} className="dos-clore">
              {cache({ statut: d.statut === "ouvert" ? "clos" : "ouvert" })}
              <button className={`btn ${d.statut === "ouvert" ? "d" : ""}`} type="submit">{d.statut === "ouvert" ? "Clore ce dossier" : "Suivre à nouveau"}</button>
              <span className="hint" style={{ margin: 0 }}>{d.statut === "ouvert" ? "Echo le clôt aussi tout seul quand le sujet est terminé." : "Il reprend place dans l'agenda et le suivi quotidien."}</span>
            </form>
          )}
        </aside>
      </div>
    </>
  );
}

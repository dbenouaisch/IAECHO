import Link from "next/link";
import { redirect } from "next/navigation";
import { published, tenantBySlug } from "@/lib/config";
import { vue } from "@/lib/themes";
import { agenda, aujourdhui, listeDossiers, themesDossiers, type Dossier } from "@/lib/decision";
import { creerDossier, statutDossier } from "../../../actions";
import { ecart, fmt, jourNum, jourSem, libelleJ, moisC, tonJ } from "./temps";

export const dynamic = "force-dynamic";

const prochaine = (d: Dossier, auj: string) => (d.echeances ?? []).filter((e) => e.date >= auj).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

export default async function Dossiers({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; vue?: string; clos?: string; refuse?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const base = `/admin/${slug}/dossiers`;
  if (sp.id && /^\d+$/.test(sp.id)) redirect(`${base}/${sp.id}`);
  const t = (await tenantBySlug(slug))!;
  const voirClos = sp.vue === "clos" || !!sp.clos;
  const auj = aujourdhui();
  const [tous, ag, cfgP] = await Promise.all([listeDossiers(t.id, ["ouvert", "propose", "clos"]), agenda(t.id, 45), published(t.id)]);
  const cfg = cfgP?.data ?? {};
  const td = await themesDossiers(t.id, cfg);
  const proposes = tous.filter((d) => d.statut === "propose");
  const enCours = tous.filter((d) => d.statut === "ouvert");
  const clos = tous.filter((d) => d.statut === "clos");
  const liste = voirClos ? clos : enCours;

  const nomsDe = (id: number) => td.get(Number(id))?.noms ?? [];
  const SANS = "Sans thème pour l'instant";
  const ordre = [...vue(cfg).themes.map((x) => x.nom), SANS];
  const groupeDe = (d: Dossier) => (nomsDe(d.id).length ? nomsDe(d.id)[0] : SANS);
  const groupes = [...new Set(liste.map(groupeDe))].sort((x, y) => (ordre.indexOf(x) + 1 || 99) - (ordre.indexOf(y) + 1 || 99));
  const rangP = { haute: 0, normale: 1, basse: 2 } as const;
  const trie = (l: Dossier[]) => [...l].sort((a, b) => rangP[a.priorite] - rangP[b.priorite] || (prochaine(a, auj)?.date ?? "9999").localeCompare(prochaine(b, auj)?.date ?? "9999"));

  return (
    <>
      <header className="ed-tete">
        <div className="ed-tete-l">
          <h1>Dossiers suivis</h1>
          <p className="muted">Les sujets qui durent : une loi, une réforme, un rachat. Echo cherche chaque matin leur prochaine étape, tient l&apos;agenda et vous dit ce qui se joue pour vous.</p>
        </div>
        <div className="ed-tete-r">
          <nav className="onglets" aria-label="Vues">
            <Link href={base} className={!voirClos ? "on" : ""} aria-current={!voirClos ? "page" : undefined}>En cours <span className="onglet-n">{enCours.length}</span></Link>
            <Link href={`${base}?vue=clos`} className={voirClos ? "on" : ""} aria-current={voirClos ? "page" : undefined}>Clos <span className="onglet-n">{clos.length}</span></Link>
          </nav>
        </div>
      </header>

      {sp.refuse && <p className="dos-flash" role="status">Dossier refusé : Echo ne le proposera plus. Ses articles importants continueront d&apos;arriver dans le mail.</p>}

      {!voirClos && proposes.length > 0 && (
        <section className="dos-prop" aria-labelledby="prop-t">
          <div className="dos-prop-h">
            <span className="dos-prop-ico" aria-hidden="true">✦</span>
            <div>
              <h2 id="prop-t">Echo propose de suivre {proposes.length > 1 ? `${proposes.length} nouveaux dossiers` : "un nouveau dossier"}</h2>
              <p className="muted">Une fois acceptés, ils entrent dans l&apos;agenda du mail et dans le récap de la semaine. Refusés, Echo ne les propose plus.</p>
            </div>
          </div>
          <ul className="dos-prop-l">
            {proposes.map((d) => (
              <li key={d.id}>
                <div className="dos-prop-c">
                  <Link href={`${base}/${d.id}`} className="dos-prop-nom">{d.nom}</Link>
                  {(d.enjeu || d.description) && <p>{d.enjeu || d.description}</p>}
                  <span className="muted">Proposé le {fmt(d.created_at)}{d.nb_etapes ? ` · ${d.nb_etapes} étape${d.nb_etapes > 1 ? "s" : ""}` : ""}{nomsDe(d.id).length ? ` · ${nomsDe(d.id).join(", ")}` : ""}</span>
                </div>
                <div className="dos-prop-a">
                  <form action={statutDossier}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={d.id} /><input type="hidden" name="statut" value="ouvert" /><input type="hidden" name="retour" value="liste" /><button className="btn s p" type="submit">Suivre</button></form>
                  <form action={statutDossier}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={d.id} /><input type="hidden" name="statut" value="refuse" /><button className="btn s" type="submit">Refuser</button></form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!voirClos && ag.length > 0 && (
        <section className="card dos-agenda" aria-labelledby="ag-t">
          <div className="dos-sec-h"><h2 id="ag-t">Agenda</h2><span className="muted">45 prochains jours · aussi dans le mail, à 7 jours</span></div>
          <ul>
            {ag.map((e, i) => {
              const j = ecart(e.date, auj);
              return (
                <li key={i} className={e.attente ? "attente" : ""}>
                  <span className="dos-date" aria-hidden="true"><span className="j">{jourNum(e.date)}</span><span className="m">{moisC(e.date)}</span></span>
                  <div className="dos-agenda-c">
                    <span className="dos-agenda-l">{e.priorite === "haute" && <span className="dos-point" title="Dossier prioritaire" aria-label="Prioritaire" />}{e.libelle}</span>
                    <span className="muted"><span className="sr">{jourSem(e.date)} {jourNum(e.date)} {moisC(e.date)} · </span><Link href={`${base}/${e.dossier_id}`}>{e.dossier}</Link></span>
                  </div>
                  <span className={`dos-j ${e.attente ? "attente" : tonJ(j)}`}>{e.attente ? "issue attendue" : libelleJ(j)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {groupes.map((g) => {
        const l = trie(liste.filter((d) => groupeDe(d) === g));
        return (
          <section key={g} className="dos-groupe" aria-label={g}>
            <h2 className="dos-groupe-t">{g} <span className="onglet-n">{l.length}</span></h2>
            {g === SANS && <p className="muted" style={{ margin: 0 }}>Le thème se déduit des articles rattachés. D&apos;ici là, ces dossiers figurent dans le récap de tous les lecteurs.</p>}
            <div className="dos-grille">
              {l.map((d) => {
                const p = prochaine(d, auj);
                const j = p ? ecart(p.date, auj) : null;
                const autres = nomsDe(d.id).slice(1);
                return (
                  <Link key={d.id} href={`${base}/${d.id}`} className={`dos-carte p-${d.priorite}${d.statut === "clos" ? " clos" : ""}`}>
                    <div className="dos-carte-h">
                      {d.priorite === "haute" ? <span className="dos-prio haute">Prioritaire</span> : d.priorite === "basse" ? <span className="dos-prio basse">Veille légère</span> : <span />}
                      <span className="muted">maj {fmt(d.updated_at)}</span>
                    </div>
                    <h3>{d.nom}</h3>
                    {(d.etat || d.derniere_etape || d.description) && <p className="dos-etat">{d.etat || d.derniere_etape || d.description}</p>}
                    {d.enjeu ? <div className="dos-enjeu"><span><strong>Pour vous</strong> {d.enjeu}</span></div> : <p className="dos-enjeu vide">L&apos;enjeu pour vous sera rédigé par Echo à la prochaine édition.</p>}
                    <div className="dos-carte-b">
                      {p && j !== null && <span className={`dos-j ${tonJ(j)}`} title={p.libelle}>{libelleJ(j)} · {p.libelle}</span>}
                      <span className={`dos-pos ${d.position ? "ok" : ""}`}>{d.position ? "✓ Position définie" : "Position à définir"}</span>
                      {autres.map((n) => <span key={n} className="dos-chip">aussi : {n}</span>)}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}

      {!liste.length && (
        <div className="empty"><div className="empty-ico" aria-hidden="true">📂</div>
          <strong>{voirClos ? "Aucun dossier clos" : "Aucun dossier en cours"}</strong>
          <span>{voirClos ? "Les dossiers terminés apparaîtront ici." : "Echo en propose quand un sujet revient plusieurs fois ; vous pouvez aussi en ouvrir un ci-dessous."}</span>
        </div>
      )}

      {!voirClos && (
        <details className="card dos-nouveau">
          <summary><span className="dos-plus" aria-hidden="true">+</span> Ouvrir un dossier</summary>
          <form action={creerDossier} className="dos-nouveau-f">
            <input type="hidden" name="slug" value={slug} />
            <div className="fields two">
              <div className="field"><label htmlFor="nom">Nom</label><input id="nom" name="nom" type="text" required placeholder="Réforme de la profession" /></div>
              <div className="field"><label htmlFor="description">Pourquoi il compte pour vous</label><input id="description" name="description" type="text" placeholder="Changerait les règles d'installation et de publicité" /></div>
            </div>
            <div className="row" style={{ alignItems: "center" }}><button className="btn p" type="submit">Ouvrir et suivre</button><span className="muted">Echo cherchera sa prochaine étape dès demain matin.</span></div>
          </form>
        </details>
      )}
    </>
  );
}

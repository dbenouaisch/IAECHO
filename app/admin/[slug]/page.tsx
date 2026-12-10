import Link from "next/link";
import { getSession } from "@/lib/auth";
import { published, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import { pilotage } from "@/lib/stats";
import { accueil, pilote } from "@/lib/accueil";
import { compte, dateCourte, dateLongue, LIBELLE_NIVEAU, LIBELLE_REJET, prenom } from "@/lib/accueil-regles";
import { peutModifier } from "@/lib/comptes-regles";
import { envoyerEdition } from "../actions";
import { Anneau, BarresTheme, COULEURS } from "../Graphiques";
import Pitch from "../Pitch";
import GuideCarte from "../GuideCarte";
import { pitchClient, rapportClient } from "@/lib/pitch";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const jourMois = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "numeric" });
const statutTag = (s: string) => <span className={`tag ${s === "succes" ? "ok" : s === "echec" ? "ko" : "warn"}`}>{s === "succes" ? "Succès" : s === "echec" ? "Échec" : "Rien à envoyer"}</span>;
const TEINTE = { haute: "#FF8A3D", suivre: "#FFD2B0", calme: "#C3C9DA" } as const;

function Jauge({ n, couleur }: { n: number; couleur: string }) {
  return <div className="acc-jauge" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ background: i < n ? couleur : undefined }} />)}</div>;
}

export default async function Dashboard({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ envoi?: string; msg?: string; suivi?: string; periode?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const periode: 7 | 30 = sp.periode === "30" ? 30 : 7;
  const t = (await tenantBySlug(slug))!;
  const [p, session, acc] = await Promise.all([published(t.id), getSession(), accueil(t.id, periode)]);
  const c = p?.data ?? {};
  const peut = !!session && peutModifier(session);
  const qui = session?.role === "client" ? prenom(session.nom) : null;
  const suivi = sp.suivi && /^https:\/\/claude\.ai\//.test(sp.suivi) ? sp.suivi : null;
  const rv0 = acc.rendezVous[0] ?? null;
  const matinDuJour = acc.matin && new Date(acc.matin.date).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }) === new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const occ = acc.occasions;

  return (
    <>
      {sp.envoi === "ok" && <section className="banner ok">Envoi lancé : Echo prépare l&apos;édition (5 à 7 minutes), puis l&apos;envoie aux destinataires actifs. Le résultat apparaîtra dans « Éditions ».{suivi && <> <a href={suivi} target="_blank" rel="noreferrer">Suivre dans Claude</a></>}</section>}
      {sp.envoi === "ko" && <section className="banner ko">{sp.msg ?? "L'envoi n'a pas pu être lancé."}</section>}
      {sp.envoi === "confirmer" && <section className="banner ko">Cochez la case de confirmation avant d&apos;envoyer.</section>}

      {/* Accueil : pour tous les comptes */}
      <section className="acc-hero">
        <div className="acc-top">
          <span className="acc-sur">Le portail de veille de {t.nom}</span>
          <nav className="acc-periode" aria-label="Période">
            <Link href={`/admin/${slug}`} aria-current={periode === 7 ? "true" : undefined}>7 jours</Link>
            <Link href={`/admin/${slug}?periode=30`} aria-current={periode === 30 ? "true" : undefined}>30 jours</Link>
          </nav>
        </div>

        <div className="acc-ouverture">
          <div className="acc-mot">
            <p className="acc-bonjour">{qui ? `Bonjour ${qui},` : "Bonjour,"}</p>
            <h1>{acc.titre}</h1>
            <div className="acc-faits">
              <p>{c.identite?.nom_agent ?? "Echo"} lit le marché chaque matin pour que le réseau garde un temps d&apos;avance.</p>
              {acc.matin && <div><strong>{acc.matin.lus}</strong><span>articles lus {matinDuJour ? "ce matin" : "à la dernière édition"}</span></div>}
              {acc.matin && <div><strong className="o">{acc.matin.retenus}</strong><span>retenus et envoyés</span></div>}
              <div><strong>{acc.dossiers.length}</strong><span>dossier{acc.dossiers.length > 1 ? "s" : ""} suivi{acc.dossiers.length > 1 ? "s" : ""}</span></div>
            </div>
          </div>
          {rv0 && (
            <div className="acc-cadran">
              <div className="acc-anneau" style={{ background: `conic-gradient(#FF6701 0deg ${Math.max(30, 360 - rv0.jours * 12)}deg, rgba(255,255,255,.16) ${Math.max(30, 360 - rv0.jours * 12)}deg 360deg)` }}>
                <div><span className="l">Rendez-vous</span><strong>{compte(rv0.jours)}</strong><span>{dateLongue(rv0.date)}</span></div>
              </div>
              <p>{rv0.libelle}<br /><span>{rv0.dossier}</span></p>
            </div>
          )}
        </div>

        <div className="acc-q3">
          <section className="acc-q">
            <p className="acc-n">Question 1</p>
            <h2>Où prendre de l&apos;avance ?</h2>
            <div className="acc-fronts">
              <div>
                <div className="acc-fl"><strong>Occasions à saisir</strong><span style={{ color: "#7BD8BE" }}>{occ.n} repérée{occ.n > 1 ? "s" : ""}</span></div>
                <Jauge n={!occ.n ? 0 : occ.moyennes ? 3 : 2} couleur="#7BD8BE" />
                <p>{occ.n ? (occ.moyennes ? `Dont ${occ.moyennes} de niveau moyen ou fort.` : "Formations, événements, nouveautés : de quoi nourrir le réseau.") : "Aucune sur la période."}</p>
              </div>
              {acc.fronts.map((f) => (
                <div key={f.nom}>
                  <div className="acc-fl"><strong>{f.nom}</strong><span style={{ color: TEINTE[f.niveau] }}>{LIBELLE_NIVEAU[f.niveau]}</span></div>
                  <Jauge n={f.cases} couleur={TEINTE[f.niveau]} />
                  <p>{f.phrase}</p>
                </div>
              ))}
            </div>
            <p className="acc-pied">Niveau d&apos;attention le plus élevé relevé dans les articles des {periode} derniers jours.</p>
          </section>

          <section className="acc-q">
            <p className="acc-n">Question 2</p>
            <h2>Quels sont nos prochains rendez-vous ?</h2>
            {acc.rendezVous.length ? (
              <ol className="acc-rv">
                {acc.rendezVous.map((r, i) => (
                  <li key={i}>
                    <div className={r.jours <= 7 ? "j proche" : "j"}><strong>{compte(r.jours)}</strong><span>{dateCourte(r.date)}</span></div>
                    <div><strong>{r.libelle}</strong><span>{r.dossier}</span></div>
                  </li>
                ))}
              </ol>
            ) : <p className="acc-vide">Aucune date annoncée pour l&apos;instant. Echo l&apos;inscrit ici dès qu&apos;une date est connue.</p>}
            {acc.sansDate.length > 0 && acc.rendezVous.length > 0 && <p className="acc-pied">Sans date pour l&apos;instant : {acc.sansDate.join(", ")}.</p>}
          </section>

          <section className="acc-q clair">
            <p className="acc-n">Question 3</p>
            <h2>Quels chiffres connaître avant les autres ?</h2>
            {acc.chiffres.length ? (
              <div className="acc-chiffres">
                {acc.chiffres.map((x, i) => (
                  <div key={i} className={i === 0 ? "un" : undefined}>
                    <strong>{x.valeur}</strong>
                    <span>{x.libelle}</span>
                    <small>{x.url ? <a href={x.url} target="_blank" rel="noreferrer">{x.source ?? "Source"}</a> : x.source}{x.source || x.url ? ", " : ""}{dateCourte(new Date(x.date).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }))}</small>
                  </div>
                ))}
              </div>
            ) : <p className="acc-vide">Echo relève ici les chiffres publics cités par les articles. Les premiers arrivent avec la prochaine édition.</p>}
            <p className="acc-pied">Chiffres publics, tirés des articles. Aucun chiffre interne.</p>
          </section>
        </div>
      </section>

      <div className="acc-deux large">
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Dossiers suivis</h2><Link href={`/admin/${slug}/dossiers`}>Voir les dossiers</Link></div>
          {acc.dossiers.length ? (
            <div className="acc-table">
              <table>
                <thead><tr><th scope="col" style={{ width: "32%" }}>Dossier</th><th scope="col" style={{ width: "42%" }}>Où on en est</th><th scope="col" style={{ width: "26%" }}>Prochain rendez-vous</th></tr></thead>
                <tbody>
                  {acc.dossiers.map((d) => (
                    <tr key={d.id}>
                      <th scope="row">{d.nom}</th>
                      <td>{d.etat ?? "Aucun fait nouveau pour l'instant."}</td>
                      <td>{d.prochain ? <span className={`tag ${d.prochain.jours <= 7 ? "warn" : ""}`} title={d.prochain.libelle}>{dateCourte(d.prochain.date)}</span> : <span className="tag">Pas de date</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted" style={{ margin: "10px 0 0" }}>Aucun dossier suivi pour l&apos;instant.</p>}
        </section>
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Nature des informations</h2><span className="muted">30 derniers jours</span></div>
          <div style={{ marginTop: 14 }}>
            <Anneau centre={String(acc.nature.total)} sous="articles" parts={[
              { label: "Opportunités", n: acc.nature.opportunite, couleur: "#0F5E4D" },
              { label: "Infos", n: acc.nature.info, couleur: "#9AA3B5" },
              { label: "Points de vigilance", n: acc.nature.risque, couleur: COULEURS.accent },
            ]} />
          </div>
          <p className="acc-note">{acc.nature.total ? `${acc.nature.opportunite} occasion${acc.nature.opportunite > 1 ? "s" : ""} repérée${acc.nature.opportunite > 1 ? "s" : ""}, et chaque point de vigilance est vu à temps pour s'y préparer.` : "Aucun article envoyé sur 30 jours."}</p>
        </section>
      </div>

      {peut && <Pilotage slug={slug} tenantId={t.id} nom={t.nom} cfg={c} periode={periode} version={p ? `v${p.version} publiée le ${fmt(p.created_at)}` : "non publiée"} superAdmin={session?.role === "super"} />}
    </>
  );
}

/** Pilotage de la veille : seulement pour les comptes qui peuvent modifier (et le super-administrateur). */
async function Pilotage({ slug, tenantId, nom, cfg: c, periode, version, superAdmin }: { slug: string; tenantId: number; nom: string; cfg: Record<string, any>; periode: 7 | 30; version: string; superAdmin: boolean }) {
  const [st, pi, rt] = await Promise.all([
    pilotage(tenantId, slug), pilote(tenantId, c, periode),
    sql()`SELECT routine_hint, envoi_manuel_le FROM tenants WHERE id = ${tenantId}`.then((r) => (r as { routine_hint: string | null; envoi_manuel_le: string | null }[])[0]),
  ]);
  const [pitch, rapport] = await Promise.all([pitchClient(tenantId, c), rapportClient(tenantId, c)]);
  const dests = (c.destinataires ?? []).filter((x: { actif: boolean }) => x.actif !== false);
  const nomDest = (email: string) => (c.destinataires ?? []).find((d: { email: string }) => String(d.email).toLowerCase() === email.toLowerCase())?.nom ?? email;
  const problemes = st.verifs.filter((v) => !v.ok);
  const sat = st.satisfaction;
  const nbAvis = sat.utile + sat.hors_sujet;
  const maxLus = Math.max(1, ...pi.editions.map((e) => e.lus));
  const maxTri = Math.max(1, pi.triRetenus, ...pi.tri.map((x) => x.n));
  const ap = pi.apprentissage;

  return (
    <>
      <div className="acc-pilotage">
        <div><h2>Pilotage de la veille</h2><p className="muted">Ce qu&apos;Echo a lu, retenu, envoyé et appris. {periode} derniers jours.</p></div>
        <span className="tag warn">Visible seulement avec le droit « Peut modifier »</span>
      </div>

      <GuideCarte href={`/admin/${slug}/guide`} />

      <div className="grid kpis acc-kpis">
        <div className="card kpi"><div className="muted">Éditions envoyées</div><div className="v">{pi.periode.editions}</div><div className="muted">{st.prochainEnvoi ? `prochaine : ${st.prochainEnvoi}` : c.planning?.actif === false ? "agent en pause" : "—"}</div></div>
        <div className="card kpi"><div className="muted">Articles lus</div><div className="v">{pi.periode.lus.toLocaleString("fr-FR")}</div><div className="muted">{pi.periode.retenus} retenu{pi.periode.retenus > 1 ? "s" : ""} après tri</div></div>
        <div className="card kpi"><div className="muted">Bruit écarté</div><div className="v" style={{ color: "#0F5E4D" }}>{pi.periode.bruit === null ? "—" : `${pi.periode.bruit} %`}</div><div className="muted">les lecteurs ne reçoivent que l&apos;utile</div></div>
        <div className="card kpi"><div className="muted">Satisfaction, 30 jours</div><div className="v" style={{ color: sat.taux === null ? "var(--muted)" : undefined }}>{sat.taux === null ? "—" : `${sat.taux} %`}</div><div className="muted">{nbAvis ? `sur ${nbAvis} avis` : "aucun avis reçu"}</div></div>
        <div className="card kpi"><div className="muted">Clics sur les articles</div><div className="v" style={{ color: "var(--accent)" }}>{pi.clics === null ? "—" : `${pi.clics} %`}</div><div className="muted">beaucoup lisent dans le mail, sans cliquer</div></div>
      </div>

      <div className="acc-deux large">
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Articles lus et retenus, édition par édition</h2><span className="acc-legende"><i style={{ background: "#DDE0E8" }} />Lus<i style={{ background: "#FF6701" }} />Retenus</span></div>
          {pi.editions.length ? (
            <div className="acc-editions" role="img" aria-label={`Articles lus et retenus sur les ${pi.editions.length} dernières éditions`}>
              {pi.editions.map((e, i) => (
                <div key={i}>
                  <span className="r">{e.retenus}</span>
                  <div className="b" style={{ height: `${Math.max(4, Math.round((82 * e.lus) / maxLus))}%` }}><div style={{ height: `${e.lus ? Math.max(6, Math.round((100 * e.retenus) / e.lus)) : 0}%` }} /></div>
                  <span className="d">{jourMois(e.date)}<br />{e.lus} lus</span>
                </div>
              ))}
            </div>
          ) : <p className="muted" style={{ margin: "10px 0 0" }}>Aucune édition réelle sur 30 jours.</p>}
        </section>
        <section className="card">
          <h2 style={{ margin: 0 }}>Le tri de la dernière édition</h2>
          {pi.tri.length ? (
            <div className="acc-tri">
              {pi.tri.map((x) => <div key={x.cle}><span>{LIBELLE_REJET[x.cle] ?? x.cle.replace(/_/g, " ")}</span><div><i style={{ width: `${Math.round((100 * x.n) / maxTri)}%` }} /></div><strong>{x.n}</strong></div>)}
              <div><span>Envoyés</span><div><i className="o" style={{ width: `${Math.round((100 * pi.triRetenus) / maxTri)}%` }} /></div><strong>{pi.triRetenus}</strong></div>
            </div>
          ) : <p className="muted" style={{ margin: "10px 0 0" }}>Le détail du tri apparaîtra après la prochaine édition.</p>}
          <p className="acc-note">Le serveur écarte le hors-sujet avant l&apos;analyse : moins de lecture, moins de consommation.</p>
        </section>
      </div>

      <div className="acc-deux">
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Les lecteurs s&apos;en servent-ils ?</h2><Link href={`/admin/${slug}/retours`}>Retours des lecteurs</Link></div>
          {pi.lecteurs.length ? (
            <div className="acc-table">
              <table>
                <thead><tr><th scope="col" style={{ width: "40%" }}>Lecteur</th><th scope="col" style={{ width: "15%" }}>Reçus</th><th scope="col" style={{ width: "15%" }}>Ouverts</th><th scope="col" style={{ width: "30%" }}>Taux de clic</th></tr></thead>
                <tbody>
                  {pi.lecteurs.map((l) => (
                    <tr key={l.email}><th scope="row">{nomDest(l.email)}</th><td>{l.recus}</td><td>{l.ouverts}</td>
                      <td><div className="acc-taux"><div><i style={{ width: `${Math.min(100, l.taux)}%` }} /></div><span>{l.taux} %</span></div></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted" style={{ margin: "10px 0 0" }}>Pas encore de lecture enregistrée.</p>}
        </section>
        <section className="card acc-appris">
          <div className="row between"><h2 style={{ margin: 0 }}>Apprentissage</h2><Link href={`/admin/${slug}/apprentissage`}>Voir le détail</Link></div>
          <p className="s">Echo s&apos;ajuste seul, sans rien vous demander.</p>
          <div className="g">
            <div><strong className="o">{ap.productives}</strong><b>Recherches productives</b><span>sur {ap.total} : Echo repart de la requête qui a le mieux marché</span></div>
            <div><strong>{ap.aReformuler}</strong><b>Recherches à reformuler</b><span>rien de récent : Echo change de mots-clés seul</span></div>
            <div><strong>{ap.ralenties}</strong><b>Recherches ralenties</b><span>jamais retenues : un jour sur deux seulement</span></div>
            <div><strong>{ap.termes}</strong><b>Termes appris</b><span>pour varier les requêtes de chaque thème</span></div>
          </div>
          <p className="acc-pied"><strong>Seuils de note :</strong> {ap.seuils ? `${ap.seuils} thème${ap.seuils > 1 ? "s" : ""} ajusté${ap.seuils > 1 ? "s" : ""} d'après les lectures.` : "aucun thème ajusté pour l'instant."} <Link href={`/admin/${slug}/tendances`}>Voir les tendances</Link></p>
        </section>
      </div>

      <section className="card">
        <div className="row between"><h2 style={{ margin: 0 }}>Thèmes : volume et satisfaction</h2><span className="muted">30 derniers jours</span></div>
        <p className="muted" style={{ margin: "4px 0 12px" }}>Barre : articles envoyés. Pastille : part des avis « Utile » sur ce thème.</p>
        <BarresTheme data={st.parTheme.slice(0, 12)} />
      </section>

      <section className="card">
        <div className="row between"><h2 style={{ margin: 0 }}>Recommandations des 14 derniers jours</h2><span className="muted">{pi.recommandations} proposition{pi.recommandations > 1 ? "s" : ""} ; une même proposition peut concerner plusieurs équipes</span></div>
        {pi.equipes.length ? <div className="acc-equipes">{pi.equipes.slice(0, 6).map((e) => <div key={e.equipe}><strong>{e.n}</strong><span>{e.equipe}</span></div>)}</div>
          : <p className="muted" style={{ margin: "10px 0 0" }}>Aucune recommandation sur 14 jours.</p>}
      </section>

      <section className={`card ${problemes.some((v) => v.niveau === "ko") ? "verif-ko" : problemes.length ? "verif-warn" : "verif-ok"}`}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>{problemes.length ? `Santé du service : ${problemes.length} point${problemes.length > 1 ? "s" : ""} à vérifier` : "Santé du service : tout est en ordre"}</h2>
          <span className="muted">Configuration {version}</span>
        </div>
        <ul className="verifs">
          {[...problemes, ...st.verifs.filter((v) => v.ok)].map((v, i) => (
            <li key={i} className={v.niveau}>
              <span className="verif-dot" aria-hidden="true" />
              <span><strong>{v.libelle}</strong>{v.detail && <span className="muted"> · {v.detail}</span>}{v.lien && !v.ok && <> · <Link href={v.lien}>Corriger</Link></>}</span>
            </li>
          ))}
        </ul>
        {st.derniereExecution && (
          <p className="muted" style={{ margin: "8px 0 0" }}>Dernière exécution : {statutTag(st.derniereExecution.statut)} {fmt(st.derniereExecution.date)} ({st.derniereExecution.mode}){st.derniereExecution.resume ? ` — ${st.derniereExecution.resume}` : ""} · <Link href={`/admin/${slug}/editions`}>Toutes les éditions</Link></p>
        )}
      </section>

      <Pitch titre={`Ce qu'Echo apporte à ${nom}`} sous="Chiffres réels : configuration publiée et 30 derniers jours" points={pitch} rapport={rapport} />

      {/* Bloc 4 : agir */}
      {rt?.routine_hint ? (
        <form action={envoyerEdition} className="card send">
          <input type="hidden" name="slug" value={slug} />
          <div style={{ flex: "1 1 260px" }}>
            <h2 style={{ margin: 0 }}>Envoyer maintenant</h2>
            <p className="muted" style={{ margin: "4px 0 8px" }}>Édition du jour en mode réel aux {dests.length} destinataire{dests.length > 1 ? "s" : ""} actif{dests.length > 1 ? "s" : ""}. Pour choisir les personnes : <Link href={`/admin/${slug}/destinataires`}>page Destinataires</Link>. Un envoi au plus toutes les 10 minutes.{rt.envoi_manuel_le ? ` Dernier envoi manuel : ${fmt(rt.envoi_manuel_le)}.` : ""}</p>
            <label className="check"><input type="checkbox" name="confirme" required /> Je confirme l&apos;envoi aux destinataires</label>
          </div>
          <button className="btn o" type="submit">Envoyer maintenant</button>
        </form>
      ) : superAdmin ? (
        <section className="card muted" style={{ fontSize: 14 }}>Envoi immédiat non configuré. Il se règle en bas de la page Destinataires (super-administrateur).</section>
      ) : null}

    </>
  );
}

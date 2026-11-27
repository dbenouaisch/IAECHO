import Link from "next/link";
import { getSession } from "@/lib/auth";
import { published, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import { pilotage } from "@/lib/stats";
import { prochainesEcheances, valeur } from "@/lib/decision";
import { ajouterIdee, envoyerEdition, statutIdee, supprimerIdee } from "../actions";
import { listeIdees, STATUTS, type Statut } from "@/lib/idees";
import { Anneau, BarresJour, BarresTheme, COULEURS } from "../Graphiques";
import Pitch from "../Pitch";
import { pitchClient, rapportClient } from "@/lib/pitch";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const fmtJ = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
const statutTag = (s: string) => <span className={`tag ${s === "succes" ? "ok" : s === "echec" ? "ko" : "warn"}`}>{s === "succes" ? "Succès" : s === "echec" ? "Échec" : "Rien à envoyer"}</span>;

export default async function Dashboard({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ envoi?: string; msg?: string; suivi?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const [p, st, session, val, ech, rt] = await Promise.all([
    published(t.id), pilotage(t.id, slug), getSession(), valeur(t.id), prochainesEcheances(t.id, 14),
    sql()`SELECT routine_hint, envoi_manuel_le FROM tenants WHERE id = ${t.id}`.then((r) => (r as { routine_hint: string | null; envoi_manuel_le: string | null }[])[0]),
  ]);
  const c = p?.data ?? {};
  const idees = session?.role === "super" ? await listeIdees().catch(() => []) : [];
  const [pitch, rapport] = await Promise.all([pitchClient(t.id, c), rapportClient(t.id, c)]);
  const dests = (c.destinataires ?? []).filter((x: { actif: boolean }) => x.actif !== false);
  const nomDest = (email: string) => dests.find((d: { email: string }) => String(d.email).toLowerCase() === email.toLowerCase())?.nom ?? email;
  const suivi = sp.suivi && /^https:\/\/claude\.ai\//.test(sp.suivi) ? sp.suivi : null;
  const problemes = st.verifs.filter((v) => !v.ok);
  const sat = st.satisfaction;
  const nbAvis = sat.utile + sat.hors_sujet;
  const tendance = sat.taux !== null && sat.avant !== null ? sat.taux - sat.avant : null;

  return (
    <>
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>Tableau de bord</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>{c.identite?.nom_agent ?? "Echo"} · {t.nom} · 30 derniers jours</p>
        </div>
        <span className={`tag ${c.planning?.actif === false ? "warn" : "ok"}`} style={{ fontSize: 14 }}>{c.planning?.actif === false ? "En pause" : "Actif"}</span>
      </div>

      {sp.envoi === "ok" && <section className="banner ok">Envoi lancé : Echo prépare l&apos;édition (5 à 7 minutes), puis l&apos;envoie aux destinataires actifs. Le résultat apparaîtra dans « Éditions ».{suivi && <> <a href={suivi} target="_blank" rel="noreferrer">Suivre dans Claude</a></>}</section>}
      {sp.envoi === "ko" && <section className="banner ko">{sp.msg ?? "L'envoi n'a pas pu être lancé."}</section>}
      {sp.envoi === "confirmer" && <section className="banner ko">Cochez la case de confirmation avant d&apos;envoyer.</section>}

      {/* Bloc 1 : où en est Echo */}
      <div className="grid kpis four">
        <div className="card kpi">
          <div className="muted">Satisfaction des lecteurs</div>
          <div className="v" style={{ color: sat.taux === null ? "var(--muted)" : sat.taux >= 70 ? COULEURS.ok : sat.taux >= 40 ? COULEURS.warn : COULEURS.ko }}>{sat.taux === null ? "—" : `${sat.taux} %`}</div>
          <div className="muted">{nbAvis ? `${sat.utile} utile${sat.utile > 1 ? "s" : ""} · ${sat.hors_sujet} hors sujet` : "aucun avis reçu"}{tendance !== null ? ` · ${tendance >= 0 ? "+" : ""}${tendance} pt vs mois précédent` : ""}</div>
        </div>
        <div className="card kpi">
          <div className="muted">Dernier envoi</div>
          <div className="v" style={{ fontSize: 18 }}>{st.dernierEnvoi ? fmtJ(st.dernierEnvoi.date) : "—"}</div>
          <div className="muted">{st.dernierEnvoi ? `${st.dernierEnvoi.articles} article${st.dernierEnvoi.articles > 1 ? "s" : ""} à ${st.dernierEnvoi.destinataires.map(nomDest).join(", ") || "—"}` : "aucune édition réelle envoyée"}</div>
        </div>
        <div className="card kpi">
          <div className="muted">Prochaine édition</div>
          <div className="v" style={{ fontSize: 18 }}>{st.prochainEnvoi ?? (c.planning?.actif === false ? "En pause" : "—")}</div>
          <div className="muted">{st.lecteurs} lecteur{st.lecteurs > 1 ? "s" : ""} · {(c.themes ?? []).filter((x: { actif: boolean }) => x.actif !== false).length} thèmes · récap le {c.planning?.jour_recap ?? "—"}</div>
        </div>
        <div className="card kpi">
          <div className="muted">Éditions sur 30 jours</div>
          <div className="v">{st.editions30.succes}<span style={{ fontSize: 14, fontWeight: 400, color: "var(--muted)" }}> envoyée{st.editions30.succes > 1 ? "s" : ""}</span></div>
          <div className="muted">{st.editions30.vide} sans nouveauté · {st.editions30.echec} en échec</div>
        </div>
      </div>

      {/* Bloc 1 bis : Echo en cinq points, chiffré pour ce client */}
      <Pitch titre={`Ce qu'Echo apporte à ${t.nom}`} sous="Chiffres réels : configuration publiée et 30 derniers jours" points={pitch} rapport={rapport} />

      {/* Bloc 2 : vérifications */}
      <section className={`card ${problemes.some((v) => v.niveau === "ko") ? "verif-ko" : problemes.length ? "verif-warn" : "verif-ok"}`}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>{problemes.length ? `${problemes.length} point${problemes.length > 1 ? "s" : ""} à vérifier` : "Tout est en ordre"}</h2>
          <span className="muted">Configuration {p ? `v${p.version} publiée le ${fmt(p.created_at)}` : "non publiée"}</span>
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

      {/* Bloc 2 bis : ce que la veille a produit */}
      <section className="card valeur">
        <div className="row between"><h2 style={{ margin: 0 }}>Ce que la veille a produit</h2><span className="muted">30 derniers jours</span></div>
        <div className="valeur-grid">
          <div><span className="v">{val.articles_lus}</span><span className="muted">articles lus à votre place</span></div>
          <div><span className="v">{val.signaux_confirmes}</span><span className="muted">signaux confirmés par plusieurs sources</span></div>
          <div><span className="v">{val.signaux_proches}</span><span className="muted">signaux près de vos implantations</span></div>
          <div><span className="v">{val.recommandations}</span><span className="muted">actions recommandées dans les bulletins</span></div>
          <div><span className="v">{val.tendances}</span><span className="muted">tendances émergentes détectées</span></div>
          <div><span className="v" style={{ color: val.echeances_15j ? COULEURS.warn : undefined }}>{val.echeances_15j}</span><span className="muted">échéances sous 15 jours</span></div>
        </div>
        {ech.length > 0 && <div style={{ marginTop: 14 }}><div className="resume-t" style={{ marginBottom: 6 }}>Échéances sous 14 jours</div><ul className="mini">{ech.map((e, i) => <li key={i}><strong>{new Date(e.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</strong> · {e.libelle} <span className="muted">({e.dossier})</span></li>)}</ul><Link href={`/admin/${slug}/dossiers`} style={{ fontSize: 13 }}>Tous les dossiers</Link></div>}
      </section>

      {/* Bloc 3 : graphiques */}
      <div className="grid two">
        <section className="card">
          <h2>Articles envoyés par jour</h2>
          <BarresJour data={st.parJour} />
        </section>
        <section className="card">
          <h2>Nature des informations</h2>
          <Anneau centre={String(st.impacts.opportunite + st.impacts.info + st.impacts.risque)} sous="articles" parts={[
            { label: "Opportunités", n: st.impacts.opportunite, couleur: COULEURS.ok },
            { label: "Infos", n: st.impacts.info, couleur: COULEURS.accent },
            { label: "Risques", n: st.impacts.risque, couleur: COULEURS.ko },
          ]} />
        </section>
      </div>
      <section className="card">
        <div className="row between"><h2 style={{ margin: 0 }}>Thèmes : volume et satisfaction</h2><Link href={`/admin/${slug}/retours`}>Retours des lecteurs</Link></div>
        <p className="muted" style={{ margin: "4px 0 12px" }}>Barre : articles envoyés sur 30 jours. Pastille : part des avis « Utile » sur ce thème.</p>
        <BarresTheme data={st.parTheme.slice(0, 12)} />
      </section>

      {/* Bloc 4 : agir */}
      {rt?.routine_hint ? (
        <form action={envoyerEdition} className="card send">
          <input type="hidden" name="slug" value={slug} />
          <div style={{ flex: "1 1 260px" }}>
            <h2 style={{ margin: 0 }}>Envoyer maintenant</h2>
            <p className="muted" style={{ margin: "4px 0 8px" }}>Édition du jour en mode réel aux {st.lecteurs} destinataire{st.lecteurs > 1 ? "s" : ""} actif{st.lecteurs > 1 ? "s" : ""}. Pour choisir les personnes : <Link href={`/admin/${slug}/destinataires`}>page Destinataires</Link>. Un envoi au plus toutes les 10 minutes.{rt.envoi_manuel_le ? ` Dernier envoi manuel : ${fmt(rt.envoi_manuel_le)}.` : ""}</p>
            <label className="check"><input type="checkbox" name="confirme" required /> Je confirme l&apos;envoi aux destinataires</label>
          </div>
          <button className="btn o" type="submit">Envoyer maintenant</button>
        </form>
      ) : session?.role === "super" ? (
        <section className="card muted" style={{ fontSize: 14 }}>Envoi immédiat non configuré. Il se règle en bas de la page Destinataires (super-administrateur).</section>
      ) : null}

      {/* Bloc 5 : idées d'amélioration (super-administrateur seulement) */}
      {session?.role === "super" && (
        <section className="card" id="idees">
          <div className="row between"><h2 style={{ margin: 0 }}>Idées pour améliorer les performances</h2><span className="muted">Visible par vous seul · {idees.filter((i) => i.statut === "a_etudier").length} à étudier</span></div>
          <p className="muted" style={{ margin: "4px 0 12px" }}>Coût, vitesse et qualité d&apos;Echo. Rien n&apos;est appliqué automatiquement : une idée retenue se met en œuvre à part.</p>
          {idees.length ? (
            <ul className="idees" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
              {idees.map((i) => (
                <li key={i.id} style={{ borderTop: "1px solid #E4E7EE", paddingTop: 12, opacity: i.statut === "ecartee" || i.statut === "faite" ? 0.6 : 1 }}>
                  <div className="row between" style={{ gap: 8, flexWrap: "wrap" }}>
                    <strong>{i.titre}</strong>
                    <span className={`tag ${i.statut === "retenue" ? "ok" : i.statut === "ecartee" ? "ko" : i.statut === "faite" ? "ok" : "warn"}`}>{STATUTS[i.statut as Statut] ?? i.statut}</span>
                  </div>
                  {i.detail && <p style={{ margin: "4px 0 8px", fontSize: 14 }}>{i.detail}</p>}
                  <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span className="muted" style={{ fontSize: 12 }}>{i.origine === "claude" ? "Proposée par Claude" : "Ajoutée à la main"} · {new Date(i.created_at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" })}</span>
                    {(Object.keys(STATUTS) as Statut[]).filter((k) => k !== i.statut).map((k) => (
                      <form key={k} action={statutIdee}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="statut" value={k} /><input type="hidden" name="back" value={`/admin/${slug}`} /><button className="btn s" type="submit">{STATUTS[k]}</button></form>
                    ))}
                    <form action={supprimerIdee}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value={`/admin/${slug}`} /><button className="btn s d" type="submit">Supprimer</button></form>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Aucune idée pour l&apos;instant.</p>}
          <form action={ajouterIdee} style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            <input type="hidden" name="back" value={`/admin/${slug}`} />
            <label htmlFor="idee-titre" style={{ fontWeight: 600 }}>Ajouter une idée</label>
            <input id="idee-titre" name="titre" type="text" required maxLength={200} placeholder="Ex. : ne lire les sources anglaises qu'un jour sur deux" />
            <textarea name="detail" maxLength={2000} placeholder="Détail (facultatif) : ce que ça change, ce que ça coûte" style={{ minHeight: 70 }} />
            <div><button className="btn p" type="submit">Ajouter l&apos;idée</button></div>
          </form>
        </section>
      )}
    </>
  );
}

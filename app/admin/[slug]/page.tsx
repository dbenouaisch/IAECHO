import Link from "next/link";
import { getSession } from "@/lib/auth";
import { published, tenantBySlug } from "@/lib/config";
import { sql } from "@/lib/db";
import { pilotage } from "@/lib/stats";
import { prochainesEcheances, valeur } from "@/lib/decision";
import { envoyerEdition } from "../actions";
import { Anneau, BarresJour, BarresTheme, COULEURS } from "../Graphiques";
import Pitch from "../Pitch";
import GuideCarte from "../GuideCarte";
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

      <GuideCarte href={`/admin/${slug}/guide`} />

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

      {/* Bloc 2 ter : ce qu'Echo apprend (anciennes entrées du menu) */}
      <div className="grid apprend">
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Tendances émergentes</h2><Link href={`/admin/${slug}/tendances`}>Voir les tendances</Link></div>
          <p className="muted" style={{ margin: "6px 0 0" }}>{val.tendances ? `${val.tendances} tendance${val.tendances > 1 ? "s" : ""} détectée${val.tendances > 1 ? "s" : ""} sur 30 jours : concurrents, fournisseurs ou sujets cités de plus en plus souvent.` : "Aucune tendance détectée sur 30 jours. Echo signale un concurrent, un fournisseur ou un sujet cité de plus en plus souvent."}</p>
        </section>
        <section className="card">
          <div className="row between"><h2 style={{ margin: 0 }}>Apprentissage</h2><Link href={`/admin/${slug}/apprentissage`}>Voir le détail</Link></div>
          <p className="muted" style={{ margin: "6px 0 0" }}>Ce qu&apos;Echo ajuste seul à partir des éditions passées et des lectures : seuils de note par thème, recherches productives, sources apprises.</p>
        </section>
      </div>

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

    </>
  );
}

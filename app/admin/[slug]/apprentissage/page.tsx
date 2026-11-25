import { published, tenantBySlug } from "@/lib/config";
import { FENETRE_LECTURES, profils, resume, seuils } from "@/lib/lectures";
import { domaine, etatsFlux, qualites, recherches, sourcesApprises } from "@/lib/apprentissage";
import { vue } from "@/lib/themes";
import { couverture, vocabulaire, DELAI } from "@/lib/couverture";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const STATUT: Record<string, [string, string]> = {
  apprentissage: ["", "en apprentissage"], productive: ["ok", "productive"], peu_productive: ["warn", "un jour sur deux"], a_reformuler: ["ko", "à reformuler"],
};
const AJ = (n: number) => (n > 0 ? <span className="tag ok">plus mis en avant</span> : n < 0 ? <span className="tag warn">moins mis en avant</span> : null);

export default async function Apprentissage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const cfg = (await published(t.id))?.data ?? {};
  const [res, lect, sl, rch, apprises, etats, qual, couv, voc] = await Promise.all([
    resume(t.id), profils(t.id), seuils(t.id, cfg), recherches(t.id, cfg), sourcesApprises(t.id), etatsFlux(t.id), qualites(t.id), couverture(t.id, cfg), vocabulaire(t.id, cfg),
  ]);
  const nomDest = (e: string) => ((cfg.destinataires ?? []) as { email: string; nom: string }[]).find((d) => String(d.email).toLowerCase() === e)?.nom ?? e;
  const sources = vue(cfg).sources;
  const etat = new Map(etats.map((x) => [x.url, x]));

  return (
    <>
      <h1>Apprentissage automatique</h1>
      <p className="muted" style={{ margin: 0 }}>Ce qu&apos;Echo apprend seul, sans rien vous demander : ce que chaque lecteur ouvre, les recherches qui rapportent, les sites qui méritent d&apos;être lus directement, et le bon seuil de note pour chaque thème. Ces réglages appris complètent la configuration sans la modifier.</p>

      <section className="card">
        <div className="row between"><h2 style={{ margin: 0 }}>Lectures par lecteur</h2><span className="muted">{FENETRE_LECTURES} derniers jours</span></div>
        <p className="muted">Chaque lien d&apos;article du bulletin passe par Echo, qui note l&apos;ouverture puis renvoie vers l&apos;article. Ce qu&apos;un lecteur ouvre ne joue que sur son propre mail. {res.suspects ? `${res.suspects} ouvertures automatiques (antivirus, aperçus) ont été ignorées.` : ""}</p>
        {lect.length === 0 ? <p className="muted">Pas encore de lecture enregistrée : le suivi démarre avec la prochaine édition.</p> : (
          <div className="scroll"><table className="cards"><thead><tr><th>Lecteur</th><th>Articles reçus</th><th>Ouverts</th><th>Ce qu&apos;Echo en retient</th></tr></thead>
            <tbody>{lect.map((p) => {
              const aj = [...p.themes.filter((x) => x.ajustement).map((x) => ({ ...x, k: "thème" })), ...p.sources.filter((x) => x.ajustement).map((x) => ({ ...x, k: "source" }))];
              return (
                <tr key={p.email}>
                  <td data-label="Lecteur" data-titre=""><strong>{nomDest(p.email)}</strong></td>
                  <td data-label="Articles reçus">{p.recus}</td>
                  <td data-label="Ouverts">{p.ouverts} ({p.taux} %)</td>
                  <td data-label="Ce qu'Echo en retient" data-wide="">{!p.exploitable ? <span className="muted">Ouvre peu d&apos;articles : il lit sans doute dans le mail, rien n&apos;est déduit.</span>
                    : aj.length ? <ul className="mini" style={{ margin: 0 }}>{aj.map((x) => <li key={x.k + x.nom}>{x.k} <strong>{x.nom}</strong> : {x.ouverts}/{x.recus} ouverts {AJ(x.ajustement)}</li>)}</ul>
                    : <span className="muted">Rien de marquant : aucun ajustement.</span>}</td>
                </tr>
              );
            })}</tbody></table></div>
        )}
      </section>

      <section className="card">
        <h2>Seuil de note par thème</h2>
        <p className="muted">Echo compare les notes qu&apos;il donne avec ce que les lecteurs ouvrent réellement. Si les articles notés au seuil ne sont presque jamais ouverts, le seuil monte d&apos;un point pour ce thème ; s&apos;ils sont lus autant que les mieux notés, il baisse d&apos;un point. Jamais plus d&apos;un point d&apos;écart avec le réglage ({sl[0]?.base ?? cfg?.analyse?.score_min ?? 3}).</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Thème</th><th>Seuil appliqué</th><th>Pourquoi</th></tr></thead>
          <tbody>{sl.map((x) => (
            <tr key={x.theme}>
              <td data-label="Thème" data-titre=""><strong>{x.theme}</strong></td>
              <td data-label="Seuil appliqué">{x.seuil} {x.seuil !== x.base && <span className={`tag ${x.seuil > x.base ? "warn" : "ok"}`}>{x.seuil > x.base ? "relevé" : "abaissé"}</span>}</td>
              <td data-label="Pourquoi" data-wide="" className="muted">{x.raison}</td>
            </tr>
          ))}</tbody></table></div>
      </section>

      <section className="card">
        <h2>Recherches web</h2>
        <p className="muted">D&apos;après les 20 dernières éditions : la requête qui a le mieux fonctionné est réutilisée, une recherche qui ne trouve plus rien est reformulée, une recherche qui ne fait jamais retenir d&apos;article ne tourne plus qu&apos;un jour sur deux, et les mots qui n&apos;amènent que du bruit sont écartés.</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Recherche</th><th>Éditions</th><th>Récents</th><th>Retenus</th><th>État</th><th>Appris</th></tr></thead>
          <tbody>{rch.map((r) => (
            <tr key={r.id}>
              <td data-label="Recherche" data-titre=""><strong>{r.nom}</strong>{r.theme !== r.nom && <><br /><span className="muted">{r.theme}</span></>}</td>
              <td data-label="Éditions">{r.editions}</td>
              <td data-label="Récents">{r.recents}</td>
              <td data-label="Retenus">{r.retenus}</td>
              <td data-label="État" data-badge=""><span className={`tag ${STATUT[r.statut][0]}`}>{STATUT[r.statut][1]}</span></td>
              <td data-label="Appris" data-wide="" className="muted">{r.requete_efficace ? <>Meilleure requête : « {r.requete_efficace} »</> : "—"}{r.exclusions_probables.length ? <><br />Mots écartés : {r.exclusions_probables.join(", ")}</> : null}</td>
            </tr>
          ))}</tbody></table></div>
      </section>

      <section className="card">
        <h2>Sources</h2>
        <p className="muted">Note de qualité sur 30 jours : part des articles lus qui finissent dans le bulletin, et part de ceux-là que les lecteurs ouvrent. Un flux illisible 5 fois de suite est mis en pause 7 jours puis réessayé. Un site qui fournit régulièrement des articles retenus est lu directement s&apos;il a un flux (robots.txt respecté).</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Source</th><th>Origine</th><th>Lus</th><th>Envoyés</th><th>Ouverts</th><th>Note</th><th>État</th></tr></thead>
          <tbody>
            {sources.map((s) => { const q = qual.get(domaine(s.url)); const e = etat.get(s.url); const pause = e?.pause_jusqu && new Date(e.pause_jusqu) > new Date(); return (
              <tr key={s.url}>
                <td data-label="Source" data-titre=""><strong>{s.nom || domaine(s.url)}</strong></td>
                <td data-label="Origine">configuration</td>
                <td data-label="Lus">{q?.collectes ?? 0}</td><td data-label="Envoyés">{q?.envoyes ?? 0}</td><td data-label="Ouverts">{q?.ouverts ?? 0}</td>
                <td data-label="Note">{q?.note ?? "—"}{q?.note != null ? " / 100" : ""}</td>
                <td data-label="État" data-badge="">{!s.actif ? <span className="tag">désactivée</span> : pause ? <span className="tag ko">en pause jusqu&apos;au {fmt(e!.pause_jusqu!)}</span> : e?.echecs ? <span className="tag warn">{e.echecs} échec{e.echecs > 1 ? "s" : ""}</span> : <span className="tag ok">lue</span>}</td>
              </tr>
            ); })}
            {apprises.map((a) => { const q = qual.get(a.domaine); return (
              <tr key={a.domaine}>
                <td data-label="Source" data-titre=""><strong>{a.domaine}</strong>{a.raison ? <><br /><span className="muted">{a.raison}</span></> : null}</td>
                <td data-label="Origine">{a.statut === "active" ? `apprise le ${fmt(a.decouverte_le)}` : `site testé le ${fmt(a.verifie_le)}`}</td>
                <td data-label="Lus">{q?.collectes ?? 0}</td><td data-label="Envoyés">{q?.envoyes ?? 0}</td><td data-label="Ouverts">{q?.ouverts ?? 0}</td>
                <td data-label="Note">{q?.note ?? "—"}{q?.note != null ? " / 100" : ""}</td>
                <td data-label="État" data-badge=""><span className={`tag ${a.statut === "active" ? "ok" : ""}`}>{a.statut === "active" ? "lue" : a.statut === "sans_flux" ? "pas de flux" : "retirée"}</span></td>
              </tr>
            ); })}
          </tbody></table></div>
      </section>
      <section className="card" id="couverture">
        <div className="row between"><h2 style={{ margin: 0 }}>Couverture des organismes</h2>{couv.length > 0 && <span className={`tag ${couv.some((x) => x.a_verifier) ? "warn" : "ok"}`}>{couv.filter((x) => !x.a_verifier).length} sur {couv.length} couverts</span>}</div>
        <p className="muted">Les organismes à surveiller du dossier d&apos;entreprise. Un organisme est couvert s&apos;il a un flux lu chaque matin, ou si un de ses contenus a été lu depuis moins de {DELAI.haute} jours (importance haute) ou {DELAI.normale} jours. Echo lance chaque jour une recherche ciblée sur quelques-uns des autres, les plus anciens d&apos;abord.</p>
        {couv.length === 0 ? <p className="muted">Aucun organisme dans le dossier d&apos;entreprise.</p> : (
          <div className="scroll"><table className="cards"><thead><tr><th>Organisme</th><th>Catégorie</th><th>Importance</th><th>Dernier contenu</th><th>État</th></tr></thead>
            <tbody>{[...couv].sort((a, b) => Number(b.a_verifier) - Number(a.a_verifier) || a.categorie.localeCompare(b.categorie) || a.nom.localeCompare(b.nom)).map((x) => (
              <tr key={x.nom}>
                <td data-label="Organisme" data-titre=""><strong>{x.nom}</strong>{x.site ? <><br /><span className="muted">{x.site}</span></> : null}</td>
                <td data-label="Catégorie">{x.categorie || "—"}</td>
                <td data-label="Importance">{x.importance === "haute" ? "Haute" : "Normale"}</td>
                <td data-label="Dernier contenu">{x.jours === null ? "jamais" : x.jours === 0 ? "aujourd'hui" : `il y a ${x.jours} j`}</td>
                <td data-label="État" data-badge="">{x.flux ? <span className="tag ok">flux lu chaque matin</span> : x.a_verifier ? <span className="tag warn">à vérifier</span> : <span className="tag ok">couvert</span>}</td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>

      {voc.length > 0 && (
        <section className="card">
          <h2>Vocabulaire appris</h2>
          <p className="muted">Termes fréquents dans les articles envoyés d&apos;un thème et absents de ses mots-clés. Echo s&apos;en sert pour varier ses requêtes.</p>
          <ul className="mini">{voc.map((v) => <li key={v.theme}><strong>{v.theme}</strong> : {v.termes.join(", ")}</li>)}</ul>
        </section>
      )}
    </>
  );
}

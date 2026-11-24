import { published, tenantBySlug, working } from "@/lib/config";
import { APPRENTISSAGE, FENETRE, LIBELLE, estEmergent, journal, mesurer, phrase, reglages } from "@/lib/emergence";
import { saveTendances } from "../../actions";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const nb = (n: number) => String(n).replace(".", ",");

export default async function Tendances({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const [{ v }, pub] = await Promise.all([working(t.id), published(t.id)]);
  const cfg = v?.data ?? {};
  const r = reglages(cfg);
  const [{ etat, mesures }, hist] = await Promise.all([mesurer(t.id, pub?.data ?? cfg), journal(t.id, 30)]);
  const pct = Math.min(100, Math.round((etat.jours / APPRENTISSAGE) * 100));

  return (
    <>
      <h1>Tendances émergentes</h1>
      <p className="muted" style={{ margin: 0 }}>Echo retient tout ce qu&apos;il lit, même les articles qu&apos;il n&apos;envoie pas. Quand un concurrent, un fournisseur, un partenaire ou un sujet est cité nettement plus que d&apos;habitude, par plusieurs sources, il le signale dans le bulletin : aucune de ces brèves ne méritait un mail, c&apos;est leur addition qui compte.</p>

      <section className="card" style={{ borderLeft: `4px solid var(--${!r.actif ? "line" : etat.pret ? "ok" : "accent"})` }}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>{!r.actif ? "Détection désactivée" : etat.pret ? "Mémoire prête : la détection est active" : etat.articles ? `Apprentissage en cours : jour ${etat.jours} sur ${APPRENTISSAGE}` : "En attente de la première édition"}</h2>
          <span className={`tag ${etat.pret && r.actif ? "ok" : "warn"}`}>{etat.articles} articles en mémoire · {etat.sources} sources</span>
        </div>
        {!etat.pret && (
          <>
            <div aria-hidden style={{ height: 8, borderRadius: 4, background: "#E7E9F0", margin: "12px 0 8px", overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: "var(--accent)" }} /></div>
            <p className="muted" style={{ margin: 0 }}>Il faut {APPRENTISSAGE} jours de mémoire pour connaître le rythme habituel de chaque nom et éviter les fausses alertes. {etat.articles ? `Premières tendances possibles dans ${etat.reste} jour${etat.reste > 1 ? "s" : ""}.` : "La mémoire commence à se remplir à la prochaine édition."} Rien à faire d&apos;ici là.</p>
          </>
        )}
      </section>

      <section className="card">
        <h2>Tendances signalées</h2>
        {hist.length === 0 ? <p className="muted">Aucune tendance détectée pour l&apos;instant.</p> : (
          <div className="scroll"><table className="cards"><thead><tr><th>Nom</th><th>Constat</th><th>Analyse</th><th>Détectée</th><th>Bulletin</th></tr></thead>
            <tbody>{hist.map((x) => (
              <tr key={x.id}>
                <td data-label="Nom" data-titre=""><strong>{x.nom}</strong><br /><span className="muted">{LIBELLE[x.type] ?? x.type}</span></td>
                <td data-label="Constat">{phrase(x)}{x.villes?.length ? <><br /><span className="muted">Vos villes citées : {x.villes.map((y) => y.ville).join(", ")}</span></> : null}</td>
                <td data-label="Analyse" data-wide="">{x.analyse ?? <span className="muted">—</span>}
                  {x.articles?.length ? <details style={{ marginTop: 4 }}><summary className="muted">{x.articles.length} articles</summary><ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{x.articles.map((a, i) => <li key={i}>{a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.titre}</a> : a.titre}{a.source ? <span className="muted"> · {a.source}</span> : null}</li>)}</ul></details> : null}</td>
                <td data-label="Détectée">{fmt(x.detecte_le)}</td>
                <td data-label="Bulletin" data-badge="">{x.emis_le ? <span className="tag ok">envoyée le {fmt(x.emis_le)}</span> : <span className="tag warn">prochaine édition</span>}</td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>

      <section className="card">
        <h2>Ce qu&apos;Echo observe</h2>
        <p className="muted">Les noms du dossier d&apos;entreprise et les sujets repérés dans la collecte, sur les {FENETRE} derniers jours, comparés à leur rythme habituel. {etat.pret ? "" : "Pendant l'apprentissage, le rythme habituel n'est pas encore connu."}</p>
        {mesures.length === 0 ? <p className="muted">Rien pour l&apos;instant : la liste se remplit dès la prochaine édition. Elle s&apos;appuie sur les concurrents, fournisseurs et partenaires du dossier d&apos;entreprise.</p> : (
          <div className="scroll"><table className="cards"><thead><tr><th>Nom</th><th>Type</th><th>{FENETRE} derniers jours</th><th>D&apos;habitude</th><th>Sources</th><th></th></tr></thead>
            <tbody>{mesures.slice(0, 40).map((m) => (
              <tr key={m.type + m.nom}>
                <td data-label="Nom" data-titre=""><strong>{m.nom}</strong></td>
                <td data-label="Type">{LIBELLE[m.type]}</td>
                <td data-label={`${FENETRE} derniers jours`}>{m.recents}</td>
                <td data-label="D'habitude">{etat.pret ? nb(m.habituel) : "—"}</td>
                <td data-label="Sources">{m.sources}</td>
                <td data-label="" data-badge="">{etat.pret && r.actif && estEmergent(m, r) ? <span className="tag ko">en accélération</span> : m.recents ? <span className="tag">stable</span> : <span className="tag">silencieux</span>}</td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>

      <section className="card">
        <h2>Réglage de la sensibilité</h2>
        <p className="muted">Les valeurs par défaut conviennent à la plupart des cas. Baisser les seuils donne plus de tendances, avec plus de fausses alertes. Une modification va dans le brouillon, à publier.</p>
        <form action={saveTendances} className="row" style={{ alignItems: "flex-end" }}>
          <input type="hidden" name="slug" value={slug} />
          <label style={{ flex: "1 1 100%", display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name="actif" defaultChecked={r.actif} style={{ width: "auto" }} /> Signaler les tendances émergentes dans le bulletin</label>
          <label style={{ flex: "1 1 180px" }}>Articles au minimum en {FENETRE} jours<input type="number" name="minimum" min={2} max={10} defaultValue={r.minimum} /></label>
          <label style={{ flex: "1 1 180px" }}>Sources différentes au minimum<input type="number" name="sources_min" min={1} max={5} defaultValue={r.sources_min} /></label>
          <label style={{ flex: "1 1 180px" }}>Fois plus que d&apos;habitude<input type="number" name="facteur" min={1.2} max={5} step={0.1} defaultValue={r.facteur} /></label>
          <button className="btn p">Enregistrer</button>
        </form>
      </section>
    </>
  );
}

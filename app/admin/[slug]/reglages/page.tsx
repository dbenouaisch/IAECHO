import { chemin } from "@/lib/chemin";
import { listVersions, published, tenantBySlug, working } from "@/lib/config";
import { restaurerSauvegarde, restore, saveReglages } from "../../actions";
import ReglagesForm from "./ReglagesForm";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });

export default async function Reglages({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ sauvegarde?: string }> }) {
  const { slug } = await params;
  const { sauvegarde } = await searchParams;
  const bilan = sauvegarde?.startsWith("ok.") ? sauvegarde.split(".").slice(1).map(Number) : null;
  const t = (await tenantBySlug(slug))!;
  const [{ v }, pub, versions] = await Promise.all([working(t.id), published(t.id), listVersions(t.id)]);
  return (
    <>
      <ReglagesForm slug={slug} cfg={v?.data ?? {}} action={saveReglages} heureTache="7 h 50" />
      <section className="card">
        <h2>Versions de la configuration</h2>
        <p className="muted">Chaque publication crée une version. Restaurer une version la recopie dans un brouillon, à vérifier puis publier. En service : {pub ? `v${pub.version}` : "aucune"}.</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Version</th><th>Statut</th><th>Date</th><th>Note</th><th></th></tr></thead>
          <tbody>{versions.map((x) => (
            <tr key={x.id}><td data-label="Version" data-titre="">v{x.version}</td><td data-label="Statut" data-badge=""><span className={`tag ${x.statut === "publie" ? "ok" : x.statut === "brouillon" ? "warn" : ""}`}>{x.statut === "publie" ? "Publiée" : x.statut === "brouillon" ? "Brouillon" : "Archivée"}</span></td>
              <td data-label="Date">{fmt(x.created_at)}</td><td data-label="Note" data-wide="" className="muted">{x.note}</td>
              <td data-label="" data-actions="">{x.statut === "archive" && (<form action={restore}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={x.version} /><button className="btn s" type="submit">Restaurer</button></form>)}</td></tr>
          ))}</tbody></table></div>
      </section>
      <section className="card" id="sauvegarde">
        <h2>Sauvegarde et restauration</h2>
        <p className="muted">Le fichier de sauvegarde contient tout ce qui fait ce client : configuration en service et brouillon, toutes les versions, historique des envois, journal, dossiers suivis, actions, retours des lecteurs et mémoire de collecte. Il ne contient aucun mot de passe ni jeton. À télécharger après chaque changement important et à ranger hors de cet ordinateur.</p>
        {bilan && <p className="banner ok">Sauvegarde restaurée : la configuration est dans un brouillon à relire puis publier. Ajoutés : {bilan[0]} articles d&apos;historique, {bilan[1]} exécutions, {bilan[2]} dossiers, {bilan[3]} actions, {bilan[4]} retours (les données déjà présentes ne sont jamais écrasées).</p>}
        {sauvegarde === "ko" && <p className="banner ko">Ce fichier n&apos;est pas une sauvegarde Echo lisible. Rien n&apos;a été modifié.</p>}
        <div className="row"><a className="btn p" href={chemin(`/api/export?client=${slug}`)}>Télécharger la sauvegarde</a></div>
        <form action={restaurerSauvegarde} className="row" style={{ marginTop: 16 }}>
          <input type="hidden" name="slug" value={slug} />
          <label style={{ flex: "1 1 260px" }}>Restaurer depuis un fichier de sauvegarde<input type="file" name="fichier" accept="application/json,.json" required /></label>
          <button className="btn">Restaurer</button>
        </form>
        <p className="muted">La restauration ne publie rien : elle recopie la configuration dans un brouillon (qui remplace le brouillon en cours s&apos;il y en a un), et ajoute à l&apos;historique, au journal, aux dossiers, aux actions et aux retours uniquement les lignes qui manquent.</p>
      </section>
    </>
  );
}

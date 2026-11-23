import { listVersions, published, tenantBySlug, working } from "@/lib/config";
import { restore, saveReglages } from "../../actions";
import ReglagesForm from "./ReglagesForm";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });

export default async function Reglages({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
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
    </>
  );
}

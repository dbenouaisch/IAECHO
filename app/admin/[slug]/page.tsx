import Link from "next/link";
import { executions, historique, listVersions, published, tenantBySlug } from "@/lib/config";
import { restore } from "../actions";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const statutTag = (s: string) => <span className={`tag ${s === "succes" ? "ok" : s === "echec" ? "ko" : "warn"}`}>{s === "succes" ? "Succès" : s === "echec" ? "Échec" : "Rien à envoyer"}</span>;

export default async function Dashboard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const [p, ex, hist, versions] = await Promise.all([published(t.id), executions(t.id, 8), historique(t.id, 7), listVersions(t.id)]);
  const c = p?.data ?? {};
  const themesActifs = (c.themes ?? []).filter((x: { actif: boolean }) => x.actif).length;
  const dest = (c.destinataires ?? []).filter((x: { actif: boolean }) => x.actif).length;
  const last = ex[0];
  return (
    <>
      <h1>Tableau de bord</h1>
      <section className="card row between">
        <div>
          <span className={`tag ${c.planning?.actif === false ? "warn" : "ok"}`}>{c.planning?.actif === false ? "En pause" : "Actif"}</span>
          <h2 style={{ marginTop: 8 }}>{c.identite?.nom_agent ?? "Echo"} · {t.nom}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {(c.planning?.jours ?? []).join(", ")} · récap le {c.planning?.jour_recap ?? "—"} · {themesActifs} thèmes actifs · {dest} destinataire(s) actif(s)
          </p>
        </div>
        <Link className="btn" href={`/admin/${slug}/reglages`}>Modifier les réglages</Link>
      </section>
      <div className="grid kpis">
        <div className="card kpi"><div className="muted">Dernière exécution</div><div className="v">{last ? statutTag(last.statut) : "—"}</div><div className="muted">{last ? `${fmt(last.created_at)} · mode ${last.mode}` : "Aucune pour l'instant"}</div></div>
        <div className="card kpi"><div className="muted">Dernière édition</div><div className="v">{last ? `${last.articles_retenus ?? 0} / ${last.articles_collectes ?? 0}` : "—"}</div><div className="muted">articles retenus / collectés</div></div>
        <div className="card kpi"><div className="muted">Envoyés sur 7 jours</div><div className="v">{hist.length}</div><div className="muted">articles archivés (éditions réelles)</div></div>
        <div className="card kpi"><div className="muted">Configuration</div><div className="v">{p ? `v${p.version}` : "—"}</div><div className="muted">{p ? `publiée le ${fmt(p.created_at)}` : "Non publiée"}</div></div>
      </div>
      <section className="card">
        <div className="row between"><h2>Dernières exécutions</h2><Link href={`/admin/${slug}/journal`}>Tout le journal</Link></div>
        <div className="scroll"><table className="cards"><thead><tr><th>Date</th><th>Mode</th><th>Statut</th><th>Collectés</th><th>Retenus</th><th>Mails</th><th>Résumé</th></tr></thead>
          <tbody>{ex.map((e) => (
            <tr key={e.id}><td data-label="Date" data-titre="">{fmt(e.created_at)}</td><td data-label="Mode">{e.mode}</td><td data-label="Statut" data-badge="">{statutTag(e.statut)}</td><td data-label="Collectés">{e.articles_collectes ?? "—"}</td><td data-label="Retenus">{e.articles_retenus ?? "—"}</td><td data-label="Mails">{e.mails_envoyes ?? "—"}</td><td data-label="Résumé" data-wide="" className="muted">{e.resume ?? e.erreur ?? ""}</td></tr>
          ))}{!ex.length && <tr><td data-vide="" colSpan={7} className="muted">Aucune exécution enregistrée.</td></tr>}</tbody></table></div>
      </section>
      <section className="card">
        <h2>Versions de la configuration</h2>
        <p className="muted">Restaurer une version la recopie dans un brouillon, à vérifier puis publier.</p>
        <div className="scroll"><table className="cards"><thead><tr><th>Version</th><th>Statut</th><th>Date</th><th>Note</th><th></th></tr></thead>
          <tbody>{versions.map((v) => (
            <tr key={v.id}><td data-label="Version" data-titre="">v{v.version}</td><td data-label="Statut" data-badge=""><span className={`tag ${v.statut === "publie" ? "ok" : v.statut === "brouillon" ? "warn" : ""}`}>{v.statut === "publie" ? "Publiée" : v.statut === "brouillon" ? "Brouillon" : "Archivée"}</span></td>
              <td data-label="Date">{fmt(v.created_at)}</td><td data-label="Note" data-wide="" className="muted">{v.note}</td>
              <td data-label="" data-actions="">{v.statut === "archive" && (<form action={restore}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={v.version} /><button className="btn s" type="submit">Restaurer</button></form>)}</td></tr>
          ))}</tbody></table></div>
      </section>
    </>
  );
}

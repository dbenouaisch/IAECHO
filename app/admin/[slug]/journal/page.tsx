import { executions, tenantBySlug } from "@/lib/config";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });

export default async function Journal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const rows = await executions(t.id, 50);
  return (
    <>
      <h1>Journal des exécutions</h1>
      <p className="muted" style={{ margin: 0 }}>Chaque édition, réussie ou non, avec ses chiffres et le détail des articles écartés.</p>
      {rows.map((e) => (
        <section key={e.id} className="card">
          <div className="row between">
            <div className="row">
              <span className={`tag ${e.statut === "succes" ? "ok" : e.statut === "echec" ? "ko" : "warn"}`}>{e.statut === "succes" ? "Succès" : e.statut === "echec" ? "Échec" : "Rien à envoyer"}</span>
              <strong>{fmt(e.created_at)}</strong><span className="muted">mode {e.mode}{e.duree_secondes ? ` · ${Math.round(e.duree_secondes / 60)} min` : ""}</span>
            </div>
            <span className="muted">{e.articles_collectes ?? "—"} collectés · {e.articles_retenus ?? "—"} retenus · {e.mails_envoyes ?? "—"} mail(s)</span>
          </div>
          {e.resume && <p style={{ margin: "10px 0 0" }}>{e.resume}</p>}
          {e.erreur && <p style={{ margin: "10px 0 0", color: "#9C2119" }}>Erreur : {e.erreur}</p>}
          {e.details && (<details style={{ marginTop: 8 }}><summary>Détails</summary><pre>{JSON.stringify(e.details, null, 2)}</pre></details>)}
        </section>
      ))}
      {!rows.length && <p className="muted">Aucune exécution enregistrée pour l&apos;instant.</p>}
    </>
  );
}

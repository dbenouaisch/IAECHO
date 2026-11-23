import Link from "next/link";
import { tenantBySlug } from "@/lib/config";
import { listeActions } from "@/lib/decision";
import { creerAction, statutAction } from "../../actions";

export const dynamic = "force-dynamic";

const fmtD = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const joursAvant = (d: string) => Math.round((new Date(d + "T12:00:00").getTime() - Date.now()) / 864e5);

export default async function Actions({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ vue?: string }> }) {
  const { slug } = await params;
  const vue = (await searchParams).vue === "toutes" ? "toutes" : "ouvertes";
  const t = (await tenantBySlug(slug))!;
  const actions = await listeActions(t.id, vue === "ouvertes" ? "ouverte" : undefined, 200);
  const base = `/admin/${slug}/actions`;
  const enRetard = actions.filter((a) => a.statut === "ouverte" && a.echeance && joursAvant(a.echeance) < 0).length;
  const retour = `${base}${vue === "toutes" ? "?vue=toutes" : ""}`;

  return (
    <>
      <div className="row between"><h1>Actions</h1><div className="row seg period"><Link className={`btn s ${vue === "ouvertes" ? "p" : ""}`} href={base}>Ouvertes</Link><Link className={`btn s ${vue === "toutes" ? "p" : ""}`} href={`${base}?vue=toutes`}>Toutes</Link></div></div>
      <p className="muted" style={{ margin: 0 }}>Les décisions que la veille recommande, avec un responsable et une échéance. Marquez-les faites ou écartées : Echo ne les reproposera pas, et le tableau de bord compte ce que la veille a produit.{enRetard ? <> <strong style={{ color: "var(--ko)" }}>{enRetard} en retard.</strong></> : ""}</p>

      <section className="card"><div className="scroll"><table className="cards">
        <thead><tr><th>Action</th><th>Qui</th><th>Quand</th><th>Enjeu</th><th>Statut</th><th></th></tr></thead>
        <tbody>
          {actions.map((a) => {
            const j = a.echeance ? joursAvant(a.echeance) : null;
            return (
              <tr key={a.id} style={a.statut !== "ouverte" ? { opacity: 0.6 } : undefined}>
                <td data-label="Action" data-titre=""><strong>{a.titre}</strong>{a.detail && <div className="muted" style={{ fontWeight: 400 }}>{a.detail}</div>}{(a.source_titre || a.dossier_nom) && <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{a.source_url ? <a href={a.source_url} target="_blank" rel="noreferrer">{a.source_titre}</a> : a.source_titre}{a.dossier_nom && <> · dossier <Link href={`/admin/${slug}/dossiers?id=${a.dossier_id}`}>{a.dossier_nom}</Link></>}</div>}</td>
                <td data-label="Qui">{a.responsable ?? <span className="muted">—</span>}</td>
                <td data-label="Quand">{a.echeance ? <span className={`tag ${a.statut !== "ouverte" ? "" : j! < 0 ? "ko" : j! <= 7 ? "warn" : "ok"}`}>{fmtD(a.echeance)}{a.statut === "ouverte" && j! < 0 ? " · en retard" : ""}</span> : <span className="muted">—</span>}</td>
                <td data-label="Enjeu" data-wide="" className="muted">{a.enjeu ?? "—"}</td>
                <td data-label="Statut" data-badge=""><span className={`tag ${a.statut === "ouverte" ? "warn" : a.statut === "faite" ? "ok" : ""}`}>{a.statut === "ouverte" ? "À faire" : a.statut === "faite" ? "Faite" : "Écartée"}</span></td>
                <td data-label="" data-actions="">
                  <div className="row vote">
                    {a.statut !== "faite" && <form action={statutAction}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="statut" value="faite" /><input type="hidden" name="retour" value={retour} /><button className="btn s vote-btn on-ok" type="submit">✓ Faite</button></form>}
                    {a.statut !== "ecartee" && <form action={statutAction}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="statut" value="ecartee" /><input type="hidden" name="retour" value={retour} /><button className="btn s vote-btn" type="submit">Écarter</button></form>}
                    {a.statut !== "ouverte" && <form action={statutAction}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="statut" value="ouverte" /><input type="hidden" name="retour" value={retour} /><button className="btn s vote-btn" type="submit">Rouvrir</button></form>}
                  </div>
                </td>
              </tr>
            );
          })}
          {!actions.length && <tr><td data-vide="" colSpan={6} className="muted">Aucune action{vue === "ouvertes" ? " ouverte" : ""}. Echo en propose quand un signal appelle une décision.</td></tr>}
        </tbody>
      </table></div></section>

      <form action={creerAction} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input type="hidden" name="slug" value={slug} />
        <h2 style={{ margin: 0 }}>Ajouter une action</h2>
        <div className="fields three">
          <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="titre">Action</label><input id="titre" name="titre" type="text" required placeholder="Briefer les centres sur le nouveau décret" /></div>
          <div className="field"><label htmlFor="responsable">Qui</label><input id="responsable" name="responsable" type="text" placeholder="Direction, Réseau, Marketing…" /></div>
          <div className="field"><label htmlFor="echeance">Quand</label><input id="echeance" name="echeance" type="date" /></div>
          <div className="field"><label htmlFor="enjeu">Enjeu</label><input id="enjeu" name="enjeu" type="text" placeholder="Renouvellements 2027" /></div>
        </div>
        <div><button className="btn p" type="submit">Ajouter</button></div>
      </form>
    </>
  );
}

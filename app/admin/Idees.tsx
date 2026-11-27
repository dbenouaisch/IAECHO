import { ajouterIdee, statutIdee, supprimerIdee } from "./actions";
import { listeIdees, STATUTS, type Statut } from "@/lib/idees";

/** Idées pour améliorer les performances d'Echo (produit, tous clients) : page maître du super-administrateur. */
export default async function Idees() {
  const idees = await listeIdees().catch(() => []);
  return (
    <section className="card" id="idees">
      <div className="row between"><h2 style={{ margin: 0 }}>Idées pour améliorer les performances</h2><span className="muted">Super-administrateur · {idees.filter((i) => i.statut === "a_etudier").length} à étudier</span></div>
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
                  <form key={k} action={statutIdee}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="statut" value={k} /><input type="hidden" name="back" value="/admin/clients" /><button className="btn s" type="submit">{STATUTS[k]}</button></form>
                ))}
                <form action={supprimerIdee}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value="/admin/clients" /><button className="btn s d" type="submit">Supprimer</button></form>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="muted">Aucune idée pour l&apos;instant.</p>}
      <form action={ajouterIdee} style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <input type="hidden" name="back" value="/admin/clients" />
        <label htmlFor="idee-titre" style={{ fontWeight: 600 }}>Ajouter une idée</label>
        <input id="idee-titre" name="titre" type="text" required maxLength={200} placeholder="Ex. : ne lire les sources anglaises qu'un jour sur deux" />
        <textarea name="detail" maxLength={2000} placeholder="Détail (facultatif) : ce que ça change, ce que ça coûte" style={{ minHeight: 70 }} />
        <div><button className="btn p" type="submit">Ajouter l&apos;idée</button></div>
      </form>
    </section>
  );
}

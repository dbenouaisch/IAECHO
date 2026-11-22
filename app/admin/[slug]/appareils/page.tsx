import { appareils, requireTenantAccess } from "@/lib/auth";
import { deconnecterAutres, revoquerAppareil } from "../../actions";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium" });

export default async function Appareils({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await requireTenantAccess(slug);
  const liste = await appareils(s);
  const retour = `/admin/${slug}/appareils`;
  const autres = liste.filter((a) => a.id !== s.sid).length;

  return (
    <>
      <h1>Appareils connectés</h1>
      <p className="muted" style={{ margin: 0 }}>
        {s.role === "super" ? "Votre accès super-administrateur" : "L'accès à cette console"} est ouvert sur ces appareils. Un appareil de confiance reste connecté 6 mois sans retaper le mot de passe. Déconnectez celui que vous ne reconnaissez pas.
      </p>
      {!s.sid && (
        <section className="banner">Cet appareil utilise une ancienne session (avant le 22 novembre). Elle reste valable jusqu&apos;à son expiration ; reconnectez-vous en cochant « Se souvenir de cet appareil » pour la faire apparaître ici.</section>
      )}
      <section className="card"><div className="scroll"><table className="cards">
        <thead><tr><th>Appareil</th><th>Type</th><th>Dernière activité</th><th>Connecté le</th><th>Expire le</th><th></th></tr></thead>
        <tbody>
          {liste.map((a) => (
            <tr key={a.id}>
              <td data-label="Appareil" data-titre=""><strong>{a.appareil ?? "Appareil inconnu"}</strong></td>
              <td data-label="Type" data-badge="">
                {a.id === s.sid ? <span className="tag ok">Cet appareil</span> : <span className={`tag ${a.souvenir ? "" : "warn"}`}>{a.souvenir ? "De confiance" : "Session courte"}</span>}
              </td>
              <td data-label="Dernière activité">{fmt(a.last_seen)}</td>
              <td data-label="Connecté le">{jour(a.created_at)}</td>
              <td data-label="Expire le">{jour(a.expires_at)}</td>
              <td data-label="" data-actions="">
                <form action={revoquerAppareil}>
                  <input type="hidden" name="id" value={a.id} /><input type="hidden" name="retour" value={retour} />
                  <button className="btn s d" type="submit">{a.id === s.sid ? "Me déconnecter" : "Déconnecter"}</button>
                </form>
              </td>
            </tr>
          ))}
          {!liste.length && <tr><td data-vide="" colSpan={6} className="muted">Aucun appareil enregistré.</td></tr>}
        </tbody>
      </table></div></section>
      {autres > 0 && (
        <form action={deconnecterAutres} className="row">
          <input type="hidden" name="retour" value={retour} />
          <button className="btn d" type="submit">Déconnecter les {autres} autre{autres > 1 ? "s" : ""} appareil{autres > 1 ? "s" : ""}</button>
        </form>
      )}
    </>
  );
}

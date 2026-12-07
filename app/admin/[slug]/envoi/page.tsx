import { tenantBySlug } from "@/lib/config";
import { ensureSchema } from "@/lib/db";
import { derniersEnvois, envoyesAujourdhui, lireEnvoi } from "@/lib/envoi";
import EnvoiForm from "./EnvoiForm";
import { envoyerTest, saveEnvoi, testerConnexion } from "./actions";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

export default async function Envoi({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; ko?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await ensureSchema();
  const t = (await tenantBySlug(slug))!;
  const [e, journal, jour] = await Promise.all([lireEnvoi(t.id), derniersEnvois(t.id, 30), envoyesAujourdhui(t.id)]);

  return (
    <>
      <h1>Envoi des mails</h1>
      <p className="muted" style={{ margin: 0 }}>
        Choisissez qui envoie les éditions : Claude avec Gmail, ou le serveur Echo par SMTP. L&apos;envoi par le serveur consomme moins de Claude ;
        Gmail, Brevo, OVH, Microsoft 365 et tout serveur SMTP sont possibles.
      </p>
      {sp.ok && <section className="banner ok">{sp.ok}</section>}
      {sp.ko && <section className="banner ko">{sp.ko}</section>}

      <section className={`card ${e.actif ? "verif-ok" : e.reglages.mode === "serveur" ? "verif-ko" : "verif-warn"}`}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <strong>{e.actif ? "Envoi par le serveur : actif" : e.reglages.mode === "serveur" ? "Envoi par le serveur : réglages incomplets" : "Envoi par Claude avec Gmail"}</strong>
            <div className="muted">
              {e.actif ? `${e.reglages.hote} · ${(e.reglages.expediteur_adresse || e.reglages.utilisateur)} · ${jour} envoi(s) aujourd'hui sur ${e.reglages.limite_jour} autorisés`
                : e.reglages.mode === "serveur" ? e.problemes.join(" ") + " En attendant, Claude envoie par Gmail."
                : "Fonctionnement d'origine. Passez au serveur pour réduire la consommation de Claude."}
            </div>
          </div>
          {e.maj && <span className="muted">Modifié le {fmt(e.maj)}</span>}
        </div>
      </section>

      <EnvoiForm slug={slug} r={e.reglages} motDePasse={e.motDePasse} action={saveEnvoi} />

      <section className="card" style={{ display: "grid", gap: 12 }}>
        <strong>Vérifier les réglages enregistrés</strong>
        <div className="row">
          <form action={testerConnexion}><input type="hidden" name="slug" value={slug} /><button className="btn" type="submit">Tester la connexion</button></form>
          <form action={envoyerTest} className="row">
            <input type="hidden" name="slug" value={slug} />
            <input name="a" type="text" placeholder="Adresse du mail de test" style={{ width: 280 }} defaultValue={e.reglages.utilisateur} />
            <button className="btn o" type="submit">Envoyer un mail de test</button>
          </form>
        </div>
        <div className="hint">Le test utilise les réglages enregistrés, même si l&apos;envoi par le serveur n&apos;est pas encore activé.</div>
      </section>

      <section className="card"><strong>Derniers envois par le serveur</strong><div className="scroll" style={{ marginTop: 10 }}><table className="cards">
        <thead><tr><th>Date</th><th>Destinataire</th><th>Objet</th><th>Statut</th></tr></thead>
        <tbody>
          {journal.map((x) => (
            <tr key={x.id}>
              <td data-label="Date">{fmt(x.created_at)}</td>
              <td data-label="Destinataire" data-titre="">{x.a}</td>
              <td data-label="Objet">{x.objet}{x.mode === "test" && <span className="tag" style={{ marginLeft: 6 }}>test</span>}</td>
              <td data-label="Statut" data-badge="">{x.statut === "envoye" ? <span className="tag ok">Envoyé</span> : <span className="tag ko" title={x.erreur ?? ""}>Échec : {x.erreur}</span>}</td>
            </tr>
          ))}
          {!journal.length && <tr><td data-vide="" colSpan={4} className="muted">Aucun envoi par le serveur pour l&apos;instant.</td></tr>}
        </tbody>
      </table></div></section>
    </>
  );
}

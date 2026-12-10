import { redirect } from "next/navigation";
import { adminConfigured, getSession } from "@/lib/auth";
import { login } from "../admin/actions";
import { FENETRE_ESSAIS_MINUTES } from "@/lib/comptes-regles";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ erreur?: string; id?: string }> }) {
  const { erreur, id } = await searchParams;
  const ident = (id ?? "").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 40);
  // Appareil déjà reconnu : pas de formulaire, on entre directement.
  const s = await getSession();
  if (s) redirect(s.role === "client" ? `/admin/${s.slug}` : "/admin/clients");
  return (
    <main style={{ maxWidth: 420, margin: "12vh auto", padding: "0 20px" }}>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row"><div className="logo" style={{ width: 34, height: 34, borderRadius: 9, background: "#FF6701", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#30395C" }}>E</div><h1 style={{ fontSize: 24 }}>Echo · console</h1></div>
        {!adminConfigured() ? (
          <p className="muted">La console n&apos;est pas encore activée : ajoutez la variable <code>ECHO_ADMIN_PASSWORD</code> (12 caractères minimum) dans Vercel, puis redéployez.</p>
        ) : (
          <form action={login} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div><label htmlFor="username">Identifiant</label><input id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} defaultValue={ident} autoFocus={!ident} placeholder="Fourni par votre administrateur" /><p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>Obligatoire pour un client. Laisser vide seulement pour l&apos;administrateur général.</p></div>
            <div><label htmlFor="password">Mot de passe</label><input id="password" name="password" type="password" autoComplete="current-password" required autoFocus={!!ident} /></div>
            <label className="check"><input type="checkbox" name="souvenir" defaultChecked /> Se souvenir de cet appareil pendant 6 mois</label>
            <p className="muted" style={{ margin: 0 }}>Décochez sur un ordinateur partagé : la session s&apos;arrêtera à la fermeture du navigateur (12 h au plus).</p>
            {erreur && <p style={{ color: "#9C2119", margin: 0 }}>{erreur === "essais" ? `Trop d'essais : réessayez dans ${FENETRE_ESSAIS_MINUTES} minutes.` : "Identifiant ou mot de passe incorrect."}</p>}
            <button className="btn p" type="submit">Se connecter</button>
          </form>
        )}
      </div>
    </main>
  );
}

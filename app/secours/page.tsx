import { redirect } from "next/navigation";
import { adminConfigured, getSession } from "@/lib/auth";
import { chemin } from "@/lib/chemin";
import { iamdm } from "@/lib/iamdm";
import { secours } from "../admin/actions";

export const dynamic = "force-dynamic";

/** Entrée de secours : le mot de passe du super-administrateur seulement, pour entrer même si IAMDM est en panne. */
export default async function Secours({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  if (await getSession()) redirect("/admin");
  return (
    <main style={{ maxWidth: 420, margin: "12vh auto", padding: "0 20px" }}>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row"><div className="logo" style={{ width: 34, height: 34, borderRadius: 9, background: "#FF6701", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#30395C" }}>E</div><h1 style={{ fontSize: 24 }}>Echo · entrée de secours</h1></div>
        {erreur === "iamdm" && <p style={{ color: "#9C2119", margin: 0 }}>L&apos;entrée par votre compte Idéal Audition n&apos;a pas abouti. Réessayez ; si cela continue, demandez à l&apos;administrateur de vérifier votre accès à Echo.</p>}
        {iamdm.actif && <a className="btn p" href={chemin("/api/auth/connexion")} style={{ textAlign: "center" }}>Entrer avec mon compte Idéal Audition</a>}
        {adminConfigured() && (
          <form action={secours} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p className="muted" style={{ margin: 0 }}>Réservé au super-administrateur, quand la connexion habituelle ne répond pas.</p>
            <div><label htmlFor="password">Mot de passe de secours</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
            {erreur === "1" && <p style={{ color: "#9C2119", margin: 0 }}>Mot de passe incorrect.</p>}
            <button className="btn" type="submit">Entrer en secours</button>
          </form>
        )}
      </div>
    </main>
  );
}

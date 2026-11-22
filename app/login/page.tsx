import { adminConfigured } from "@/lib/auth";
import { login } from "../admin/actions";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return (
    <main style={{ maxWidth: 420, margin: "12vh auto", padding: "0 20px" }}>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row"><div className="logo" style={{ width: 34, height: 34, borderRadius: 9, background: "#FF6701", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#30395C" }}>E</div><h1 style={{ fontSize: 24 }}>Echo · console</h1></div>
        {!adminConfigured() ? (
          <p className="muted">La console n&apos;est pas encore activée : ajoutez la variable <code>ECHO_ADMIN_PASSWORD</code> (12 caractères minimum) dans Vercel, puis redéployez.</p>
        ) : (
          <form action={login} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div><label htmlFor="password">Mot de passe administrateur</label><input id="password" name="password" type="password" required autoFocus /></div>
            {erreur && <p style={{ color: "#9C2119", margin: 0 }}>Mot de passe incorrect.</p>}
            <button className="btn p" type="submit">Se connecter</button>
          </form>
        )}
      </div>
    </main>
  );
}

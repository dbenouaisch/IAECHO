import { chemin } from "@/lib/chemin";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { iamdm } from "@/lib/iamdm";
import { getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

const ok = { color: "#1A6B43", fontWeight: 700 } as const;
const ko = { color: "#9C2119", fontWeight: 700 } as const;

export default async function Home() {
  // Appareil reconnu : la page d'accueil mène droit à la console.
  const session = await getSession();
  if (session) redirect(session.role === "client" ? `/admin/${session.slug}` : "/admin/clients");
  // Echo branché sur IAMDM : l'adresse courte mène à la connexion, puis à la console. L'état reste lisible sur /api/health.
  if (iamdm.actif) redirect("/admin");
  const s = await getStatus();
  return (
    <main style={{ maxWidth: 720, margin: "48px auto", padding: "0 24px" }}>
      <h1 style={{ color: "#30395C", marginBottom: 4 }}>Echo · serveur de l'agent de veille</h1>
      <p style={{ color: "#5B6577", marginTop: 0 }}>Connecteur Claude (MCP) : <code>{chemin("/api/mcp")}</code> · état : <code>{chemin("/api/health")}</code> · <a href={chemin("/admin")}>Console d&apos;administration</a></p>
      <section style={{ background: "#fff", border: "1px solid #E3E6ED", borderRadius: 12, padding: 24 }}>
        <p>
          Base de données :{" "}
          {s.base === "ok" ? <span style={ok}>connectée</span> : s.base === "absente" ? <span style={ko}>absente — ajoutez une base Postgres (Neon) dans l'onglet Storage du projet Vercel</span> : <span style={ko}>erreur — {s.erreur}</span>}
        </p>
        {s.clients.length > 0 && (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #E3E6ED" }}>Client</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #E3E6ED" }}>Variable du jeton</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #E3E6ED" }}>Jeton</th>
              </tr>
            </thead>
            <tbody>
              {s.clients.map((c) => (
                <tr key={c.slug}>
                  <td style={{ padding: 8 }}>{c.nom}</td>
                  <td style={{ padding: 8 }}><code>{c.variable_jeton}</code></td>
                  <td style={{ padding: 8 }}>{c.jeton_configure ? <span style={ok}>configuré</span> : <span style={ko}>à ajouter (32 caractères minimum)</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

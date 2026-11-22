import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { draft, published, tenantBySlug } from "@/lib/config";
import { listTenants } from "@/lib/tenants";
import { discard, logout, publish } from "../actions";
import Nav from "./Nav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const t = await tenantBySlug(slug);
  if (!t) notFound();
  const [d, p, tenants] = await Promise.all([draft(t.id), published(t.id), listTenants()]);
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <div className="logo">E</div>
          <div><div style={{ fontFamily: "Raleway,Arial", fontWeight: 800, fontSize: 19 }}>Echo</div><div style={{ fontSize: 12, color: "#C9CED9" }}>Agent de veille</div></div>
        </div>
        <div className="client">
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".05em", color: "#C9CED9" }}>Client</div>
          <div style={{ fontWeight: 700 }}>{t.nom}</div>
          {tenants.length > 1 && (
            <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
              {tenants.filter((x) => x.slug !== slug).map((x) => (
                <Link key={x.slug} href={`/admin/${x.slug}`} style={{ color: "#DDE1EA", fontSize: 13 }}>→ {x.nom}</Link>
              ))}
            </div>
          )}
        </div>
        <Nav slug={slug} />
        <div style={{ marginTop: "auto", fontSize: 12, color: "#DDE1EA", padding: "0 8px", lineHeight: 1.6 }}>
          Version publiée : {p ? `v${p.version}` : "aucune"}<br />
          <form action={logout}><button className="btn s" type="submit" style={{ marginTop: 8, background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,.35)" }}>Se déconnecter</button></form>
        </div>
      </aside>
      <main className="main">
        <div className="wrap">
          {d && (
            <div className="banner row between">
              <div>
                <strong>Brouillon v{d.version} non publié.</strong>{" "}
                <span className="muted">Les éditions utilisent encore la version {p ? `v${p.version}` : "—"}. Dernière modification : {d.note}.</span>
              </div>
              <div className="row">
                <form action={discard}><input type="hidden" name="slug" value={slug} /><button className="btn s d" type="submit">Abandonner</button></form>
                <form action={publish}><input type="hidden" name="slug" value={slug} /><button className="btn s o" type="submit">Publier le brouillon</button></form>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

import { adressesPreparation, enPreparation, MESSAGE_PREPARATION } from "@/lib/preparation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTenantAccess } from "@/lib/auth";
import { peutModifier } from "@/lib/comptes-regles";
import { draft, published, tenantBySlug } from "@/lib/config";
import { listTenants } from "@/lib/tenants";
import { discard, logout, publish } from "../actions";
import Nav from "./Nav";
import MobileNav from "../MobileNav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await requireTenantAccess(slug);
  const t = await tenantBySlug(slug);
  if (!t) notFound();
  const [d, p, tenants] = await Promise.all([draft(t.id), published(t.id), listTenants()]);
  const lecture = !peutModifier(session);
  const qui = session.role === "client" && session.nom ? session.nom : null;
  return (
    <div className={`shell${d ? " has-draft" : ""}`}>
      <MobileNav
        slug={slug}
        titre={t.nom}
        sousTitre={p ? `Version publiée v${p.version}` : "Aucune version publiée"}
        brouillon={d ? { version: d.version, note: d.note ?? "", publiee: p?.version ?? null } : null}
        publish={lecture ? undefined : publish}
        discard={lecture ? undefined : discard}
        autres={session.role === "super" ? tenants.filter((x) => x.slug !== slug).map((x) => ({ slug: x.slug, nom: x.nom })) : []}
        superAdmin={session.role === "super"}
        logout={logout}
      />
      <aside className="side">
        <div className="brand">
          <div className="logo">E</div>
          <div><div style={{ fontFamily: "Raleway,Arial", fontWeight: 800, fontSize: 19 }}>Echo</div><div style={{ fontSize: 12, color: "#C9CED9" }}>Agent de veille</div></div>
        </div>
        <div className="client">
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".05em", color: "#C9CED9" }}>Client</div>
          <div style={{ fontWeight: 700 }}>{t.nom}</div>
          {session.role === "super" && (
            <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
              {tenants.filter((x) => x.slug !== slug).map((x) => (
                <Link key={x.slug} href={`/admin/${x.slug}`} style={{ color: "#DDE1EA", fontSize: 13 }}>→ {x.nom}</Link>
              ))}
              <Link href="/admin/clients" style={{ color: "#fff", fontSize: 13, fontWeight: 700 }}>Gérer les clients</Link>
            </div>
          )}
        </div>
        <Nav slug={slug} />
        <div style={{ marginTop: "auto", fontSize: 12, color: "#DDE1EA", padding: "0 8px", lineHeight: 1.6 }}>
          Echo · agent de veille<br />Les éditions utilisent la version publiée.
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <div className="who">{session.role === "super" && <><Link href="/admin/clients" style={{ color: "var(--muted)", fontWeight: 400 }}>Clients</Link><span style={{ color: "var(--muted)", margin: "0 8px" }}>›</span></>}{t.nom}</div>
            <div className="muted">Configuration publiée : {p ? `v${p.version}` : "aucune"}</div>
          </div>
          <div className="state">
            {d ? (
              <>
                <span className="tag warn">Brouillon v{d.version} non publié</span>
                <span className="muted" style={{ maxWidth: 320 }}>{d.note}</span>
                {!lecture && <form action={discard}><input type="hidden" name="slug" value={slug} /><button className="btn s d" type="submit">Abandonner</button></form>}
                {!lecture && <form action={publish}><input type="hidden" name="slug" value={slug} /><button className="btn s o" type="submit">Publier</button></form>}
              </>
            ) : (
              <span className="tag ok">À jour : aucune modification en attente</span>
            )}
            {qui && <span className="muted">Connecté : {qui}</span>}
            <form action={logout}><button className="btn s" type="submit">Se déconnecter</button></form>
          </div>
        </header>
        {lecture && <div className="banner" role="status" style={{ margin: "12px 24px 0" }}><strong>Consultation seule.</strong> Vous pouvez tout consulter ; les modifications ne sont pas enregistrées. Pour changer un réglage, demandez à l&apos;administrateur de la veille.</div>}
        {enPreparation() && <div className="banner" role="status" style={{ margin: "12px 24px 0" }}><strong>Mode préparation.</strong> {MESSAGE_PREPARATION} Adresses d&apos;essai : {adressesPreparation().join(", ")}.</div>}
        <div className="content">
          <div className="wrap">{children}</div>
        </div>
      </main>
    </div>
  );
}

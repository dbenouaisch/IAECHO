import Link from "next/link";
import { cookies } from "next/headers";
import { requireSuper } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { tokenEnvName } from "@/lib/tenants";
import MobileNav from "../MobileNav";
import Pitch from "../Pitch";
import { pitchGenerique } from "@/lib/pitch";
import { accesClient, basculerClient, configurerEnvoiImmediat, creerClient, logout, oublierSecret, renouvelerJeton, retirerAccesClient, retirerEnvoiImmediat, revoquerJeton } from "../actions";

export const dynamic = "force-dynamic";

type Ligne = { id: number; slug: string; nom: string; actif: boolean; token_hint: string | null; token_cree_le: string | null; acces: boolean; created_at: string; version: number | null; routine_hint: string | null; routine_url: string | null; derniere: { created_at: string; statut: string; mode: string; articles_retenus: number | null; mails_envoyes: number | null } | null; envoyes30: number; utile30: number; hs30: number; lecteurs: number };

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "—");
const ERREURS: Record<string, string> = { nom: "Indiquez un nom de client.", existe: "Un client avec cet identifiant existe déjà." };

export default async function Clients({ searchParams }: { searchParams: Promise<{ erreur?: string; ok?: string }> }) {
  await requireSuper();
  await ensureSchema();
  const { erreur, ok } = await searchParams;
  const clients = (await sql()`SELECT t.id, t.slug, t.nom, t.actif, t.token_hint, t.token_cree_le, (t.admin_hash IS NOT NULL) AS acces, t.created_at, t.routine_hint, t.routine_url,
      (SELECT MAX(version) FROM configs c WHERE c.tenant_id = t.id AND c.statut = 'publie') AS version,
      (SELECT row_to_json(e) FROM (SELECT created_at, statut, mode, articles_retenus, mails_envoyes FROM executions x WHERE x.tenant_id = t.id ORDER BY created_at DESC LIMIT 1) e) AS derniere,
      (SELECT count(*)::int FROM historique h WHERE h.tenant_id = t.id AND h.date_envoi > now() - interval '30 days') AS envoyes30,
      (SELECT count(*) FILTER (WHERE valeur = 'utile')::int FROM avis a WHERE a.tenant_id = t.id AND a.updated_at > now() - interval '30 days') AS utile30,
      (SELECT count(*) FILTER (WHERE valeur = 'hors_sujet')::int FROM avis a WHERE a.tenant_id = t.id AND a.updated_at > now() - interval '30 days') AS hs30,
      (SELECT count(*)::int FROM (SELECT jsonb_array_elements(c.data->'destinataires') d FROM configs c WHERE c.tenant_id = t.id AND c.statut = 'publie' ORDER BY c.version DESC LIMIT 1) x WHERE coalesce((x.d->>'actif')::boolean, true)) AS lecteurs
    FROM tenants t ORDER BY t.created_at`) as Ligne[];
  const fmtD = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
  const sante = (c: Ligne) => {
    if (!c.actif) return ["", "Suspendu"] as const;
    if (!c.version) return ["ko", "Non publié"] as const;
    if (c.derniere?.statut === "echec") return ["ko", "Dernier passage en échec"] as const;
    if (c.derniere && Date.now() - new Date(c.derniere.created_at).getTime() > 4 * 864e5) return ["warn", "Aucun passage depuis 4 jours"] as const;
    if (!c.derniere) return ["warn", "Jamais exécuté"] as const;
    return ["ok", "En service"] as const;
  };
  const raw = (await cookies()).get("echo_secret")?.value;
  let secret: { label: string; valeur: string } | null = null;
  try { secret = raw ? JSON.parse(Buffer.from(raw, "base64url").toString()) : null; } catch { secret = null; }

  return (
    <div className="shell">
      <MobileNav slug={null} titre="Clients Echo" sousTitre={`${clients.length} client(s)`} autres={clients.map((c) => ({ slug: c.slug, nom: c.nom }))} superAdmin logout={logout} />
      <aside className="side">
        <div className="brand"><div className="logo">E</div><div><div style={{ fontFamily: "Raleway,Arial", fontWeight: 800, fontSize: 19 }}>Echo</div><div style={{ fontSize: 12, color: "#C9CED9" }}>Super-administrateur</div></div></div>
        <nav style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Link href="/admin/clients" className="on">Clients</Link>
          {clients.map((c) => <Link key={c.slug} href={`/admin/${c.slug}`}>→ {c.nom}</Link>)}
          {clients[0] && <Link href={`/admin/${clients[0].slug}/appareils`}>Appareils connectés</Link>}
        </nav>
      </aside>
      <main className="main">
        <header className="topbar"><div className="who">Clients Echo</div><form action={logout}><button className="btn s" type="submit">Se déconnecter</button></form></header>
        <div className="content"><div className="wrap">
          {secret && (
            <section className="banner" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <strong>{secret.label}</strong>
              <code style={{ fontSize: 16, background: "#fff", border: "1px solid #E3E6ED", borderRadius: 8, padding: "10px 12px", wordBreak: "break-all", userSelect: "all" }}>{secret.valeur}</code>
              <span className="muted">Copiez-le maintenant : il ne sera plus jamais affiché. Il est stocké uniquement sous forme d&apos;empreinte.</span>
              <form action={oublierSecret}><button className="btn s p" type="submit">C&apos;est copié, masquer</button></form>
            </section>
          )}

          <h1>Clients</h1>
          <p className="muted" style={{ margin: 0 }}>Vue d&apos;ensemble de tous les agents de veille. Cliquez sur un client pour entrer dans sa console ; le tableau ci-dessous gère les accès et les jetons.</p>
          <Pitch titre="Echo en cinq points" sous="Ce que chaque client obtient, quel que soit son métier" points={pitchGenerique()} />
          <div className="grid clients">
            {clients.map((c) => {
              const [niv, lib] = sante(c);
              const tot = c.utile30 + c.hs30;
              return (
                <Link key={c.slug} href={`/admin/${c.slug}`} className={`card client-card ${niv}`}>
                  <div className="row between"><strong style={{ fontSize: 17 }}>{c.nom}</strong><span className={`tag ${niv}`}>{lib}</span></div>
                  <div className="client-kpis">
                    <div><span className="v">{c.lecteurs}</span><span className="muted">lecteur{c.lecteurs > 1 ? "s" : ""}</span></div>
                    <div><span className="v">{c.envoyes30}</span><span className="muted">articles / 30 j</span></div>
                    <div><span className="v">{tot ? `${Math.round((100 * c.utile30) / tot)} %` : "—"}</span><span className="muted">satisfaction</span></div>
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>{c.derniere ? `Dernier passage ${fmtD(c.derniere.created_at)} · ${c.derniere.statut === "succes" ? `${c.derniere.mails_envoyes ?? 0} mail(s) envoyé(s)` : c.derniere.statut === "echec" ? "échec" : "rien à envoyer"}` : "Aucun passage enregistré"} · config {c.version ? `v${c.version}` : "non publiée"}</div>
                </Link>
              );
            })}
          </div>
          <h2 style={{ marginTop: 10 }}>Accès et jetons</h2>
          {erreur === "routine_url" && <section className="banner ko">Envoi immédiat non enregistré : l&apos;<strong>adresse</strong> n&apos;est pas reconnue. Elle doit ressembler à https://api.anthropic.com/v1/claude_code/routines/trig_…/fire (celle de l&apos;onglet « Method Not Allowed »).</section>}
          {erreur === "routine_cle" && <section className="banner ko">Envoi immédiat non enregistré : la <strong>clé</strong> n&apos;est pas reconnue. Elle doit commencer par sk-ant- (utilisez l&apos;icône copier à côté du jeton plutôt qu&apos;une sélection à la souris). Vérifiez aussi que l&apos;adresse et la clé ne sont pas inversées.</section>}
          {ok === "routine" && <section className="banner ok">Envoi immédiat configuré : le bouton « Envoyer maintenant » est disponible sur le tableau de bord du client.</section>}
          <section className="card"><div className="scroll"><table className="cards">
            <thead><tr><th>Client</th><th>Statut</th><th>Configuration</th><th>Jeton du connecteur</th><th>Accès console du client</th><th>Envoi immédiat</th><th></th></tr></thead>
            <tbody>{clients.map((c) => (
              <tr key={c.id}>
                <td data-label="Client" data-titre=""><Link href={`/admin/${c.slug}`}><strong>{c.nom}</strong></Link><div className="muted">{c.slug} · créé le {fmt(c.created_at)}</div></td>
                <td data-label="Statut" data-badge=""><span className={`tag ${c.actif ? "ok" : "ko"}`}>{c.actif ? "Actif" : "Suspendu"}</span></td>
                <td data-label="Configuration" data-wide="">{c.version ? `v${c.version} publiée` : <span className="tag warn">Non publiée</span>}</td>
                <td data-label="Jeton du connecteur" data-wide="">
                  {c.token_hint ? <>…{c.token_hint} <span className="muted">({fmt(c.token_cree_le)})</span></> : <span className="muted">Variable Vercel {tokenEnvName(c.slug)}</span>}
                  <div className="row" style={{ marginTop: 6 }}>
                    <form action={renouvelerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">{c.token_hint ? "Renouveler" : "Créer un jeton"}</button></form>
                    {c.token_hint && <form action={revoquerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Révoquer</button></form>}
                  </div>
                </td>
                <td data-label="Accès console du client" data-wide="">
                  {c.acces ? <span className="tag ok">Activé</span> : <span className="muted">Aucun</span>}
                  <div className="row" style={{ marginTop: 6 }}>
                    <form action={accesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">{c.acces ? "Nouveau mot de passe" : "Créer un accès"}</button></form>
                    {c.acces && <form action={retirerAccesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Retirer</button></form>}
                  </div>
                </td>
                <td data-label="Envoi immédiat" data-wide="">
                  {c.routine_hint ? <><span className="tag ok">Configuré</span> <span className="muted">clé …{c.routine_hint}</span></> : <span className="muted">Non configuré</span>}
                  <details style={{ marginTop: 6 }}>
                    <summary className="muted" style={{ cursor: "pointer" }}>{c.routine_hint ? "Changer la clé" : "Configurer"}</summary>
                    <form action={configurerEnvoiImmediat} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8, minWidth: 240 }}>
                      <input type="hidden" name="slug" value={c.slug} />
                      <label htmlFor={`ru-${c.slug}`}>Adresse (URL) du déclencheur API</label>
                      <input id={`ru-${c.slug}`} name="routine_url" type="url" required placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire" defaultValue={c.routine_url ?? ""} />
                      <label htmlFor={`rt-${c.slug}`}>Clé (sk-ant-…)</label>
                      <input id={`rt-${c.slug}`} name="routine_token" type="password" required autoComplete="off" />
                      <button className="btn s p" type="submit">Enregistrer</button>
                    </form>
                    {c.routine_hint && <form action={retirerEnvoiImmediat} style={{ marginTop: 6 }}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Retirer</button></form>}
                  </details>
                </td>
                <td data-label="" data-actions=""><form action={basculerClient}><input type="hidden" name="slug" value={c.slug} /><button className={`btn s ${c.actif ? "d" : ""}`} type="submit">{c.actif ? "Suspendre" : "Réactiver"}</button></form></td>
              </tr>
            ))}</tbody>
          </table></div>
            <p className="muted" style={{ marginBottom: 0 }}>Suspendre un client coupe immédiatement son connecteur et son accès à la console ; ses données sont conservées. Un jeton créé ici remplace la variable Vercel du client.</p>
          </section>

          <form action={creerClient} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2>Nouveau client</h2>
            {erreur && <p style={{ color: "#9C2119", margin: 0 }}>{ERREURS[erreur] ?? "Erreur."}</p>}
            <div className="grid">
              <div><label htmlFor="nom">Nom de la société</label><input id="nom" name="nom" type="text" required /></div>
              <div><label htmlFor="slug">Identifiant (facultatif)</label><input id="slug" name="slug" type="text" placeholder="calculé depuis le nom" /></div>
              <div><label htmlFor="site">Site web</label><input id="site" name="site" type="url" placeholder="https://" /></div>
            </div>
            <p className="muted" style={{ margin: 0 }}>Crée l&apos;espace du client avec une configuration de départ en brouillon (sans thèmes ni destinataires) et génère son jeton de connecteur, affiché une seule fois.</p>
            <div><button className="btn p" type="submit">Créer le client</button></div>
          </form>
        </div></div>
      </main>
    </div>
  );
}

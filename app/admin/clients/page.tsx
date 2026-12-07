import Link from "next/link";
import { cookies, headers } from "next/headers";
import { requireSuper } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { tokenEnvName } from "@/lib/tenants";
import MobileNav from "../MobileNav";
import Pitch from "../Pitch";
import Idees from "../Idees";
import { pitchGenerique, rapportGenerique } from "@/lib/pitch";
import { accesClient, basculerClient, basculerCompte, creerClient, creerCompte, deconnecterClient, definirAcces, droitsCompte, logout, motDePasseCompte, oublierSecret, renouvelerJeton, retirerAccesClient, revoquerJeton, supprimerCompte } from "../actions";
import { LIBELLE_DROITS, type Droits } from "@/lib/comptes-regles";
import Copier from "../Copier";
import MotDePasse from "../MotDePasse";
import { BASE } from "@/lib/chemin";

export const dynamic = "force-dynamic";

type Ligne = { id: number; slug: string; nom: string; actif: boolean; token_hint: string | null; token_cree_le: string | null; acces: boolean; mdp_lisible: boolean; admin_login: string | null; admin_mdp_le: string | null; sessions: number; derniere_connexion: string | null; created_at: string; version: number | null; routine_hint: string | null; routine_url: string | null; derniere: { created_at: string; statut: string; mode: string; articles_retenus: number | null; mails_envoyes: number | null } | null; envoyes30: number; utile30: number; hs30: number; lecteurs: number };

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "—");
const ERREURS: Record<string, string> = { nom: "Indiquez un nom de client.", existe: "Un client avec cet identifiant existe déjà." };
const ERREURS_ACCES: Record<string, string> = {
  identifiant: "Identifiant refusé : 3 caractères au moins, sans espace ni accent (lettres, chiffres, point, tiret, ou une adresse e-mail).",
  identifiant_pris: "Cet identifiant est déjà utilisé par un autre client.",
  mdp_court: "Mot de passe refusé : 12 caractères au minimum.",
  mdp_diff: "Les deux mots de passe ne sont pas identiques.",
};
const OK_ACCES: Record<string, string> = {
  mdp: "Mot de passe changé. Les appareils du client ont été déconnectés : il devra se reconnecter avec le nouveau.",
  identifiant: "Identifiant enregistré : c'est celui affiché ci-dessous. Le mot de passe ne change pas.",
  inchange: "Rien n'a changé : l'identifiant reçu est le même qu'avant. Si vous en aviez saisi un autre, votre navigateur l'a peut-être remplacé par un identifiant enregistré : ressaisissez-le.",
  deconnecte: "Tous les appareils du client ont été déconnectés.",
};
const ERREURS_COMPTES: Record<string, string> = {
  compte_identifiant: "Identifiant refusé : 3 caractères au moins, sans espace ni accent (lettres, chiffres, point, tiret, ou une adresse e-mail).",
  compte_pris: "Cet identifiant est déjà utilisé (par un autre compte ou un accès client).",
};
const OK_COMPTES: Record<string, string> = {
  compte_droits: "Droits modifiés : ils s'appliquent dès la page suivante, sans déconnexion.",
  compte_supprime: "Compte supprimé : ses appareils sont déconnectés.",
};
type Compte = { id: number; tenant_id: number; login: string; nom: string | null; droits: Droits; actif: boolean; mdp_le: string; sessions: number; derniere: string | null };
const fmtL = (d: string | null) => (d ? new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais");

export default async function Clients({ searchParams }: { searchParams: Promise<{ erreur?: string; ok?: string; client?: string }> }) {
  await requireSuper();
  await ensureSchema();
  const { erreur, ok, client } = await searchParams;
  const h = await headers();
  // Adresse publique d'Echo, préfixe compris (« /echo » sur le VPS) : sert aux liens à copier (connexion, connecteur).
  const origine = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "echo-agent-eta.vercel.app"}${BASE}`;
  const clients = (await sql()`SELECT t.id, t.slug, t.nom, t.actif, t.token_hint, t.token_cree_le, (t.admin_hash IS NOT NULL) AS acces, (t.admin_mdp_enc IS NOT NULL) AS mdp_lisible, t.admin_login, t.admin_mdp_le, t.created_at,
      (SELECT count(*)::int FROM sessions se WHERE se.role = 'client' AND se.slug = t.slug AND se.revoked_at IS NULL AND se.expires_at > now()) AS sessions,
      (SELECT max(last_seen) FROM sessions se WHERE se.role = 'client' AND se.slug = t.slug) AS derniere_connexion, t.routine_hint, t.routine_url,
      (SELECT MAX(version) FROM configs c WHERE c.tenant_id = t.id AND c.statut = 'publie') AS version,
      (SELECT row_to_json(e) FROM (SELECT created_at, statut, mode, articles_retenus, mails_envoyes FROM executions x WHERE x.tenant_id = t.id ORDER BY created_at DESC LIMIT 1) e) AS derniere,
      (SELECT count(*)::int FROM historique h WHERE h.tenant_id = t.id AND h.date_envoi > now() - interval '30 days') AS envoyes30,
      (SELECT count(*) FILTER (WHERE valeur = 'utile')::int FROM avis a WHERE a.tenant_id = t.id AND a.updated_at > now() - interval '30 days') AS utile30,
      (SELECT count(*) FILTER (WHERE valeur = 'hors_sujet')::int FROM avis a WHERE a.tenant_id = t.id AND a.updated_at > now() - interval '30 days') AS hs30,
      (SELECT count(*)::int FROM (SELECT jsonb_array_elements(c.data->'destinataires') d FROM configs c WHERE c.tenant_id = t.id AND c.statut = 'publie' ORDER BY c.version DESC LIMIT 1) x WHERE coalesce((x.d->>'actif')::boolean, true)) AS lecteurs
    FROM tenants t ORDER BY t.created_at`) as Ligne[];
  const comptes = (await sql()`SELECT c.id, c.tenant_id, c.login, c.nom, c.droits, c.actif, c.mdp_le,
      (SELECT count(*)::int FROM sessions se WHERE se.compte_id = c.id AND se.revoked_at IS NULL AND se.expires_at > now()) AS sessions,
      (SELECT max(last_seen) FROM sessions se WHERE se.compte_id = c.id) AS derniere
    FROM comptes c ORDER BY c.created_at`) as Compte[];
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
  let secret: { label: string; valeur: string; slug?: string; bloc?: "acces" | "connecteur" | "comptes" } | null = null;
  try { secret = raw ? JSON.parse(Buffer.from(raw, "base64url").toString()) : null; } catch { secret = null; }

  return (
    <div className="shell">
      <MobileNav slug={null} titre="Clients Echo" sousTitre={`${clients.length} client(s)`} autres={clients.map((c) => ({ slug: c.slug, nom: c.nom }))} superAdmin logout={logout} />
      <aside className="side">
        <div className="brand"><div className="logo">E</div><div><div style={{ fontFamily: "Raleway,Arial", fontWeight: 800, fontSize: 19 }}>Echo</div><div style={{ fontSize: 12, color: "#C9CED9" }}>Super-administrateur</div></div></div>
        <nav style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Link href="/admin/clients" className="on">Clients</Link>
          <a href="#idees">Idées d&apos;amélioration</a>
          {clients.map((c) => <Link key={c.slug} href={`/admin/${c.slug}`}>→ {c.nom}</Link>)}
          {clients[0] && <Link href={`/admin/${clients[0].slug}/appareils`}>Appareils connectés</Link>}
        </nav>
      </aside>
      <main className="main">
        <header className="topbar"><div className="who">Clients Echo</div><form action={logout}><button className="btn s" type="submit">Se déconnecter</button></form></header>
        <div className="content"><div className="wrap">
          {secret && !secret.slug && (
            <section className="banner" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <strong>{secret.label}</strong>
              <code style={{ fontSize: 16, background: "#fff", border: "1px solid #E3E6ED", borderRadius: 8, padding: "10px 12px", wordBreak: "break-all", userSelect: "all" }}>{secret.valeur}</code>
              <span className="muted">Copiez-le maintenant : il ne sera plus jamais affiché. Il est stocké uniquement sous forme d&apos;empreinte.</span>
              <form action={oublierSecret}><button className="btn s p" type="submit">C&apos;est copié, masquer</button></form>
            </section>
          )}

          <h1>Clients</h1>
          <p className="muted" style={{ margin: 0 }}>Vue d&apos;ensemble de tous les agents de veille. Cliquez sur un client pour entrer dans sa console ; le tableau ci-dessous gère les accès et les jetons.</p>
          <Pitch titre="Echo en six points" sous="Ce que chaque client obtient, quel que soit son métier" points={pitchGenerique()} rapport={rapportGenerique()} />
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
          <div className="adm-intro">
            <h2>Administration des clients</h2>
            <p className="muted">Pour chaque client, deux clés indépendantes : l&apos;<strong>accès console</strong> pour les personnes, le <strong>jeton du connecteur</strong> pour Claude. Les secrets ne sont jamais conservés en clair : ils s&apos;affichent une seule fois, à leur création.</p>
          </div>
          {clients.map((c) => {
            const urlAcces = `${origine}/login?id=${encodeURIComponent(c.admin_login ?? c.slug)}`;
            const ident = c.admin_login ?? c.slug;
            const message = `Bonjour,\n\nVotre espace Echo est prêt : vous y réglez votre veille (thèmes, destinataires, consignes) et suivez ses résultats.\n\nAdresse : ${urlAcces}\nIdentifiant : ${ident}\nMot de passe : transmis séparément.\n\nCochez « Se souvenir de cet appareil » : vous n'aurez plus à le saisir pendant 6 mois.`;
            const ici = client === c.slug;
            const secretIci = (bloc: "acces" | "connecteur" | "comptes") => secret && secret.slug === c.slug && secret.bloc === bloc ? (
              <div className="adm-secret" role="alert">
                <strong>{secret.label}</strong>
                <Copier valeur={secret.valeur} libelle="Copier" />
                <form action={oublierSecret}><input type="hidden" name="ancre" value={`#${bloc}-${c.slug}`} /><button className="btn s p" type="submit">C&apos;est copié, masquer</button></form>
              </div>
            ) : null;
            return (
              <section key={c.id} className={`card adm${c.actif ? "" : " off"}`}>
                <header className="adm-h">
                  <div>
                    <div className="row" style={{ gap: 10, alignItems: "center" }}><h3><Link href={`/admin/${c.slug}`}>{c.nom}</Link></h3><span className={`tag ${c.actif ? "ok" : "ko"}`}>{c.actif ? "Actif" : "Suspendu"}</span></div>
                    <div className="muted adm-meta">Code client <code>{c.slug}</code> · créé le {fmt(c.created_at)} · configuration {c.version ? `v${c.version} publiée` : "non publiée"}</div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <Link className="btn s" href={`/admin/${c.slug}`}>Ouvrir sa console</Link>
                    <form action={basculerClient}><input type="hidden" name="slug" value={c.slug} /><button className={`btn s ${c.actif ? "d" : "p"}`} type="submit">{c.actif ? "Suspendre" : "Réactiver"}</button></form>
                  </div>
                </header>

                <div className="adm-grid">
                  {/* ——— Accès console ——— */}
                  <div className="adm-bloc" id={`acces-${c.slug}`}>
                    <div className="adm-bloc-h"><span className="adm-ico" aria-hidden="true">👤</span><div><h4>Accès console du client</h4><p className="muted">Pour la personne qui règle la veille chez le client. Elle ne voit que l&apos;espace {c.nom}, jamais cette page ni les autres clients.</p></div></div>
                    {secretIci("acces")}
                    {ici && erreur && ERREURS_ACCES[erreur] && <div className="banner ko">{ERREURS_ACCES[erreur]}</div>}
                    {ici && ok && OK_ACCES[ok] && <div className={`banner ${ok === "inchange" ? "warn" : "ok"}`}>{OK_ACCES[ok]}</div>}
                    {!c.acces ? (
                      <div className="adm-vide">
                        <p><strong>Aucun accès pour l&apos;instant.</strong> Créez-le : un identifiant ({c.slug}) et un mot de passe de 16 caractères sont générés, le mot de passe s&apos;affiche une seule fois.</p>
                        <form action={accesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn p" type="submit">Créer l&apos;accès</button></form>
                      </div>
                    ) : (
                      <>
                        <dl className="adm-dl">
                          <dt>Adresse de connexion</dt><dd><Copier valeur={urlAcces} /></dd>
                          <dt>Identifiant</dt><dd><Copier valeur={ident} /></dd>
                          <dt>Mot de passe</dt><dd><MotDePasse slug={c.slug} disponible={c.mdp_lisible} /> <span className="muted">changé le {fmtL(c.admin_mdp_le)}</span></dd>
                          <dt>Utilisation</dt><dd>{c.sessions ? <span className="tag ok">{c.sessions} appareil{c.sessions > 1 ? "s" : ""} connecté{c.sessions > 1 ? "s" : ""}</span> : <span className="tag">Aucun appareil connecté</span>} <span className="muted">dernière activité : {fmtL(c.derniere_connexion)}</span></dd>
                        </dl>
                        <details className="adm-det">
                          <summary>Message prêt à envoyer au client</summary>
                          <Copier valeur={message} multiligne libelle="Copier le message" />
                          <p className="hint">Envoyez le mot de passe par un autre canal (SMS, de vive voix).</p>
                        </details>
                        <details className="adm-det" open={ici && !!erreur}>
                          <summary>Changer l&apos;identifiant ou le mot de passe</summary>
                          {/* Deux formulaires séparés : un champ texte placé à côté de champs mot de passe est pris pour un nom d'utilisateur
                              et réécrit par certains navigateurs (Safari) et gestionnaires de mots de passe. */}
                          <form action={definirAcces} className="adm-form" autoComplete="off">
                            <input type="hidden" name="slug" value={c.slug} /><input type="hidden" name="quoi" value="identifiant" />
                            <div><label htmlFor={`id-${c.slug}`}>Nouvel identifiant</label><input key={ident} id={`id-${c.slug}`} name="nouvel_identifiant" type="text" defaultValue={ident} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" /></div>
                            <p className="hint" style={{ margin: 0 }}>Le mot de passe ne change pas et le client reste connecté.</p>
                            <div className="row" style={{ gap: 8 }}><button className="btn s p" type="submit">Enregistrer l&apos;identifiant</button></div>
                          </form>
                          <form action={definirAcces} className="adm-form" style={{ marginTop: 12 }}>
                            <input type="hidden" name="slug" value={c.slug} /><input type="hidden" name="quoi" value="mot_de_passe" />
                            <div className="adm-form-2">
                              <div><label htmlFor={`pw-${c.slug}`}>Nouveau mot de passe</label><input id={`pw-${c.slug}`} name="mot_de_passe" type="password" autoComplete="new-password" minLength={12} required placeholder="12 caractères minimum" /></div>
                              <div><label htmlFor={`pw2-${c.slug}`}>Confirmation</label><input id={`pw2-${c.slug}`} name="confirmation" type="password" autoComplete="new-password" required /></div>
                            </div>
                            <p className="hint" style={{ margin: 0 }}>Un nouveau mot de passe déconnecte tous les appareils du client.</p>
                            <div className="row" style={{ gap: 8 }}><button className="btn s p" type="submit">Enregistrer le mot de passe</button></div>
                          </form>
                          <div className="adm-ou">ou</div>
                          <form action={accesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">Générer un mot de passe sûr</button> <span className="hint">16 caractères, affiché une seule fois.</span></form>
                        </details>
                        <div className="row adm-actions">
                          {c.sessions > 0 && <form action={deconnecterClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">Déconnecter ses appareils</button></form>}
                          <form action={retirerAccesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Retirer l&apos;accès</button></form>
                        </div>
                      </>
                    )}
                  </div>

                  {/* ——— Connecteur Claude ——— */}
                  <div className="adm-bloc" id={`connecteur-${c.slug}`}>
                    <div className="adm-bloc-h"><span className="adm-ico" aria-hidden="true">🔌</span><div><h4>Jeton du connecteur Claude</h4><p className="muted">La clé que <strong>Claude</strong> (pas une personne) présente au serveur Echo pour lire la configuration de {c.nom}, sa mémoire, et archiver chaque édition. Sans jeton valide, la veille ne part pas.</p></div></div>
                    {secretIci("connecteur")}
                    <dl className="adm-dl">
                      <dt>État</dt><dd>{c.token_hint ? <><span className="tag ok">Relié</span> <span className="muted">jeton …{c.token_hint}, créé le {fmt(c.token_cree_le)}</span></> : <><span className="tag warn">Variable Vercel</span> <span className="muted">{tokenEnvName(c.slug)}</span></>}</dd>
                      <dt>Dernier usage</dt><dd>{c.derniere ? <span className="muted">édition du {fmtD(c.derniere.created_at)} ({c.derniere.statut === "succes" ? "envoyée" : c.derniere.statut === "echec" ? "échec" : "rien à envoyer"})</span> : <span className="muted">aucun passage enregistré</span>}</dd>
                      <dt>Adresse du connecteur</dt><dd><Copier valeur={`${origine}/api/mcp`} /></dd>
                    </dl>
                    <details className="adm-det">
                      <summary>Comment il sert, et quand le renouveler</summary>
                      <ol className="adm-steps">
                        <li>Dans Claude : <strong>Paramètres › Connecteurs › Echo</strong>, adresse ci-dessus, en-tête <code>Authorization: Bearer &lt;jeton&gt;</code>. Un jeton par client : il ne donne accès qu&apos;aux données de {c.nom}.</li>
                        <li>La tâche planifiée et le bouton « Envoyer maintenant » passent par ce connecteur, chaque matin.</li>
                        <li><strong>Renouveler</strong> seulement en cas de fuite ou de départ d&apos;un prestataire : l&apos;ancien cesse aussitôt de fonctionner. Recollez le nouveau dans Claude dans la foulée, sinon l&apos;édition suivante échoue.</li>
                      </ol>
                    </details>
                    <div className="row adm-actions">
                      <form action={renouvelerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">{c.token_hint ? "Renouveler le jeton" : "Créer un jeton"}</button></form>
                      {c.token_hint && <form action={revoquerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Révoquer</button></form>}
                    </div>
                  </div>
                </div>

                {/* ——— Comptes nommés ——— */}
                <div className="adm-bloc" id={`comptes-${c.slug}`} style={{ marginTop: 16 }}>
                  <div className="adm-bloc-h"><span className="adm-ico" aria-hidden="true">👥</span><div><h4>Autres identifiants</h4><p className="muted">Un identifiant et un mot de passe par personne, en plus de l&apos;accès console ci-dessus. « Peut modifier » : tout régler ; « Consultation seule » : tout voir, rien changer. Chacun ne voit que l&apos;espace {c.nom}.</p></div></div>
                  {secretIci("comptes")}
                  {ici && erreur && ERREURS_COMPTES[erreur] && <div className="banner ko">{ERREURS_COMPTES[erreur]}</div>}
                  {ici && ok && OK_COMPTES[ok] && <div className="banner ok">{OK_COMPTES[ok]}</div>}
                  {comptes.filter((x) => x.tenant_id === c.id).length > 0 && (
                    <div className="scroll"><table className="cards">
                      <thead><tr><th>Identifiant</th><th>Personne</th><th>Droits</th><th>État</th><th>Dernière activité</th><th></th></tr></thead>
                      <tbody>
                        {comptes.filter((x) => x.tenant_id === c.id).map((x) => (
                          <tr key={x.id} style={x.actif ? undefined : { opacity: 0.55 }}>
                            <td data-label="Identifiant" data-titre=""><code>{x.login}</code></td>
                            <td data-label="Personne">{x.nom ?? "—"}</td>
                            <td data-label="Droits">
                              <form action={droitsCompte} className="row" style={{ gap: 6 }}>
                                <input type="hidden" name="compte" value={x.id} />
                                <select name="droits" defaultValue={x.droits} aria-label={`Droits de ${x.login}`}>
                                  <option value="modifier">{LIBELLE_DROITS.modifier}</option>
                                  <option value="lecture">{LIBELLE_DROITS.lecture}</option>
                                </select>
                                <button className="btn s" type="submit">Appliquer</button>
                              </form>
                            </td>
                            <td data-label="État">{x.actif ? <span className="tag ok">Actif</span> : <span className="tag">Suspendu</span>} {x.sessions > 0 && <span className="muted">{x.sessions} appareil{x.sessions > 1 ? "s" : ""}</span>}</td>
                            <td data-label="Dernière activité" className="muted">{fmtL(x.derniere)}</td>
                            <td data-label="">
                              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                                <form action={motDePasseCompte}><input type="hidden" name="compte" value={x.id} /><button className="btn s" type="submit">Nouveau mot de passe</button></form>
                                <form action={basculerCompte}><input type="hidden" name="compte" value={x.id} /><button className="btn s" type="submit">{x.actif ? "Suspendre" : "Réactiver"}</button></form>
                                <form action={supprimerCompte}><input type="hidden" name="compte" value={x.id} /><button className="btn s d" type="submit">Supprimer</button></form>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                  )}
                  <form action={creerCompte} className="adm-form" autoComplete="off">
                    <input type="hidden" name="slug" value={c.slug} />
                    <div className="adm-form-2">
                      <div><label htmlFor={`cl-${c.slug}`}>Identifiant</label><input id={`cl-${c.slug}`} name="login" type="text" required minLength={3} placeholder="prenom.nom ou adresse e-mail" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" /></div>
                      <div><label htmlFor={`cn-${c.slug}`}>Personne (facultatif)</label><input id={`cn-${c.slug}`} name="nom" type="text" maxLength={80} placeholder="Prénom Nom" autoComplete="off" /></div>
                    </div>
                    <div><label htmlFor={`cd-${c.slug}`}>Droits</label>
                      <select id={`cd-${c.slug}`} name="droits" defaultValue="lecture">
                        <option value="lecture">{LIBELLE_DROITS.lecture} : tout voir, rien changer</option>
                        <option value="modifier">{LIBELLE_DROITS.modifier} : régler la veille</option>
                      </select>
                    </div>
                    <p className="hint" style={{ margin: 0 }}>Un mot de passe de 16 caractères est généré et affiché une seule fois. Connexion : {origine}/login, avec l&apos;identifiant.</p>
                    <div className="row" style={{ gap: 8 }}><button className="btn s p" type="submit">Ajouter l&apos;identifiant</button></div>
                  </form>
                </div>
                <p className="hint adm-foot">Suspendre coupe d&apos;un coup le connecteur et l&apos;accès console ; les données sont conservées. L&apos;envoi immédiat se règle dans la page Destinataires du client.</p>
              </section>
            );
          })}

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

          <Idees />
        </div></div>
      </main>
    </div>
  );
}

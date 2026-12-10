import { iamdm } from "@/lib/iamdm";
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
import { LIBELLE_DROITS, MDP_MIN, type Droits } from "@/lib/comptes-regles";
import Copier from "../Copier";
import Compte from "../Compte";
import MotDePasse from "../MotDePasse";
import { BASE } from "@/lib/chemin";

export const dynamic = "force-dynamic";

/** Deux initiales pour le monogramme d'une personne (ou d'un client). */
const initiales = (t: string) => {
  const mots = t.replace(/[@.].*$/, "").split(/[\s._-]+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "?") + (mots[1]?.[0] ?? "")).toUpperCase();
};

/** Choix du mot de passe : généré (affiché une fois) ou saisi deux fois. Les champs n'apparaissent qu'avec « Le choisir ». */
function ChoixMotDePasse({ id, titre }: { id: string; titre: string }) {
  return (
    <fieldset className="cli-choix cli-mdp">
      <legend>{titre}</legend>
      <div className="cli-seg">
        <label><input type="radio" name="mdp_mode" value="generer" defaultChecked /><span>Le générer pour moi</span></label>
        <label><input type="radio" name="mdp_mode" value="choisir" /><span>Le choisir</span></label>
      </div>
      <p className="hint cli-mdp-gen">16 caractères sûrs, affichés une seule fois pour que vous les transmettiez.</p>
      <div className="cli-2 cli-mdp-saisie">
        <div><label htmlFor={`${id}-1`}>Mot de passe</label><input id={`${id}-1`} name="mot_de_passe" type="password" autoComplete="new-password" minLength={MDP_MIN} placeholder={`${MDP_MIN} caractères au moins`} /></div>
        <div><label htmlFor={`${id}-2`}>Confirmation</label><input id={`${id}-2`} name="confirmation" type="password" autoComplete="new-password" placeholder="le même, une seconde fois" /></div>
      </div>
    </fieldset>
  );
}

/** Droits : deux cartes à choisir, chacune avec ce qu'elle permet. */
function ChoixDroits({ nom, valeur, id }: { nom: string; valeur: Droits; id: string }) {
  return (
    <div className="cli-droits">
      <label htmlFor={`${id}-m`}><input id={`${id}-m`} type="radio" name={nom} value="modifier" defaultChecked={valeur === "modifier"} /><span><strong>{LIBELLE_DROITS.modifier}</strong>Thèmes, sources, destinataires, consignes, envoi.</span></label>
      <label htmlFor={`${id}-l`}><input id={`${id}-l`} type="radio" name={nom} value="lecture" defaultChecked={valeur === "lecture"} /><span><strong>{LIBELLE_DROITS.lecture}</strong>Tout voir, rien changer.</span></label>
    </div>
  );
}

type Ligne = { id: number; slug: string; nom: string; actif: boolean; token_hint: string | null; token_cree_le: string | null; acces: boolean; mdp_lisible: boolean; admin_login: string | null; admin_mdp_le: string | null; sessions: number; derniere_connexion: string | null; created_at: string; version: number | null; routine_hint: string | null; routine_url: string | null; derniere: { created_at: string; statut: string; mode: string; articles_retenus: number | null; mails_envoyes: number | null } | null; envoyes30: number; utile30: number; hs30: number; lecteurs: number };

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "—");
const ERREURS: Record<string, string> = { nom: "Indiquez un nom de client.", existe: "Un client avec cet identifiant existe déjà." };
const ERREURS_ACCES: Record<string, string> = {
  identifiant: "Identifiant refusé : 3 caractères au moins, sans espace ni accent (lettres, chiffres, point, tiret, ou une adresse e-mail).",
  identifiant_pris: "Cet identifiant est déjà utilisé par un autre client.",
  mdp_court: `Mot de passe refusé : ${MDP_MIN} caractères au minimum.`,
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
  compte_mdp_court: `Mot de passe refusé : ${MDP_MIN} caractères au minimum.`,
  compte_mdp_diff: "Les deux mots de passe ne sont pas identiques.",
};
const OK_COMPTES: Record<string, string> = {
  compte_droits: "Droits modifiés : ils s'appliquent dès la page suivante, sans déconnexion.",
  compte_supprime: "Personne retirée : ses appareils sont déconnectés.",
  compte_cree: "Personne ajoutée avec le mot de passe que vous avez choisi.",
  compte_mdp: "Mot de passe changé. Ses appareils ont été déconnectés.",
};
type Compte = { id: number; tenant_id: number; login: string; nom: string | null; droits: Droits; actif: boolean; mdp_le: string; sessions: number; derniere: string | null };
const fmtL = (d: string | null) => (d ? new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais");

export default async function Clients({ searchParams }: { searchParams: Promise<{ erreur?: string; ok?: string; client?: string }> }) {
  const session = await requireSuper();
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
  let secret: { label: string; valeur: string; slug?: string; bloc?: string } | null = null;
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
        <header className="topbar"><div className="who">Clients Echo</div><div className="state"><Compte session={session} /><form action={logout}><button className="btn s" type="submit">Se déconnecter</button></form></div></header>
        <div className="content"><div className="wrap">
          {secret && !secret.slug && (
            <section className="banner" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <strong>{secret.label}</strong>
              <code style={{ fontSize: 16, background: "#fff", border: "1px solid #E3E6ED", borderRadius: 8, padding: "10px 12px", wordBreak: "break-all", userSelect: "all" }}>{secret.valeur}</code>
              <span className="muted">Copiez-le maintenant : il ne sera plus jamais affiché. Il est stocké uniquement sous forme d&apos;empreinte.</span>
              <form action={oublierSecret}><button className="btn s p" type="submit">C&apos;est copié, masquer</button></form>
            </section>
          )}

          <header className="cli-intro">
            <h1>Clients</h1>
            <p>Chaque client a son agent de veille. Ici, vous voyez s&apos;il tourne, vous donnez accès aux personnes et vous reliez Claude.</p>
          </header>

          {clients.map((c) => {
            const [niv, lib] = sante(c);
            const tot = c.utile30 + c.hs30;
            const urlAcces = `${origine}/login?id=${encodeURIComponent(c.admin_login ?? c.slug)}`;
            const ident = c.admin_login ?? c.slug;
            const message = `Bonjour,\n\nVotre espace Echo est prêt : vous y réglez votre veille (thèmes, destinataires, consignes) et suivez ses résultats.\n\nAdresse : ${urlAcces}\nIdentifiant : ${ident}\nMot de passe : transmis séparément.\n\nCochez « Se souvenir de cet appareil » : vous n'aurez plus à le saisir pendant 6 mois.`;
            const ici = client === c.slug;
            const sesComptes = comptes.filter((x) => x.tenant_id === c.id);
            const secretIci = (blocs: string[]) => secret && secret.slug === c.slug && secret.bloc && blocs.includes(secret.bloc) ? (
              <div className="cli-secret" role="alert">
                <p>{secret.label}</p>
                <Copier valeur={secret.valeur} libelle="Copier" />
                <form action={oublierSecret}><input type="hidden" name="ancre" value={`#acces-${c.slug}`} /><button className="btn s p" type="submit">C&apos;est copié, masquer</button></form>
              </div>
            ) : null;
            const msgAcces = ici && erreur ? ERREURS_ACCES[erreur] ?? ERREURS_COMPTES[erreur] : null;
            const okAcces = ici && ok ? OK_ACCES[ok] ?? OK_COMPTES[ok] : null;
            return (
              <article key={c.id} className={`cli${c.actif ? "" : " off"}`} aria-labelledby={`nom-${c.slug}`}>
                <header className="cli-h">
                  <div className="cli-titre">
                    <h2 id={`nom-${c.slug}`}><Link href={`/admin/${c.slug}`}>{c.nom}</Link></h2>
                    <span className={`cli-etat ${niv}`}>{lib}</span>
                  </div>
                  <div className="cli-actions">
                    <Link className="btn o" href={`/admin/${c.slug}`}>Ouvrir sa console</Link>
                    <form action={basculerClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn cli-ghost" type="submit">{c.actif ? "Suspendre" : "Réactiver"}</button></form>
                  </div>
                  <dl className="cli-chiffres">
                    <div><dt>Lecteurs</dt><dd>{c.lecteurs}</dd></div>
                    <div><dt>Articles sur 30 jours</dt><dd>{c.envoyes30}</dd></div>
                    <div><dt>Jugés utiles</dt><dd>{tot ? `${Math.round((100 * c.utile30) / tot)} %` : "—"}</dd></div>
                    <div><dt>Dernier passage</dt><dd className="cli-petit">{c.derniere ? <>{fmtD(c.derniere.created_at)}<span>{c.derniere.statut === "succes" ? `${c.derniere.mails_envoyes ?? 0} mail${(c.derniere.mails_envoyes ?? 0) > 1 ? "s" : ""}` : c.derniere.statut === "echec" ? "en échec" : "rien à envoyer"}</span></> : "aucun"}</dd></div>
                    <div><dt>Configuration</dt><dd className="cli-petit">{c.version ? `version ${c.version}` : "non publiée"}</dd></div>
                  </dl>
                </header>

                {/* ——— Qui peut entrer ——— */}
                <section className="cli-sec" id={`acces-${c.slug}`} aria-labelledby={`qui-${c.slug}`}>
                  <span id={`comptes-${c.slug}`} className="cli-ancre" />
                  <div className="cli-sec-h">
                    <div>
                      <h3 id={`qui-${c.slug}`}>Qui peut entrer</h3>
                      {iamdm.actif
                        ? <p>Les accès se donnent maintenant dans <a href={`${iamdm.publique}/admin`}>IAMDM</a> (Administration › Accès). Les anciens comptes ci-dessous sont gardés, mais n&apos;ouvrent plus Echo.</p>
                        : <p>Chacun ne voit que l&apos;espace {c.nom}. Adresse de connexion : <span className="cli-url">{origine}/login</span></p>}
                    </div>
                  </div>
                  {secretIci(["acces", "comptes"])}
                  {msgAcces && <div className="banner ko" role="alert">{msgAcces}</div>}
                  {okAcces && <div className={`banner ${ok === "inchange" ? "warn" : "ok"}`} role="status">{okAcces}</div>}

                  <ul className="cli-gens">
                    {/* Accès principal */}
                    <li className="cli-pers">
                      <div className="cli-pers-l">
                        <span className="cli-mono" aria-hidden="true">{initiales(c.nom)}</span>
                        <div className="cli-pers-id">
                          <strong>Accès principal</strong>
                          <span>{c.acces ? <code>{ident}</code> : "pas encore créé"}{iamdm.actif && c.acces && <> · ancien compte</>}</span>
                        </div>
                        <span className="cli-droit modifier">{LIBELLE_DROITS.modifier}</span>
                        <span className="cli-vu">{c.acces ? <>{c.sessions ? `${c.sessions} appareil${c.sessions > 1 ? "s" : ""}` : "aucun appareil"}<br />vu {fmtL(c.derniere_connexion)}</> : null}</span>
                      </div>
                      {!iamdm.actif && (!c.acces ? (
                        <form action={accesClient} className="cli-pers-r"><input type="hidden" name="slug" value={c.slug} /><button className="btn s p" type="submit">Créer l&apos;accès</button></form>
                      ) : (
                        <details className="cli-gerer" open={ici && !!erreur && !!ERREURS_ACCES[erreur]}>
                          <summary className="btn s">Gérer</summary>
                          <div className="cli-panneau">
                            <div className="cli-ligne"><span>Identifiant</span><Copier valeur={ident} /></div>
                            <div className="cli-ligne"><span>Mot de passe</span><div><MotDePasse slug={c.slug} disponible={c.mdp_lisible} /><p className="hint">Changé le {fmtL(c.admin_mdp_le)}.</p></div></div>
                            <div className="cli-ligne"><span>Message au client</span><Copier valeur={message} multiligne libelle="Copier le message" /></div>
                            <form action={definirAcces} className="cli-form" autoComplete="off">
                              <input type="hidden" name="slug" value={c.slug} /><input type="hidden" name="quoi" value="identifiant" />
                              <div><label htmlFor={`id-${c.slug}`}>Changer l&apos;identifiant</label><input key={ident} id={`id-${c.slug}`} name="nouvel_identifiant" type="text" defaultValue={ident} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" /></div>
                              <div className="cli-form-pied"><span className="hint">Le mot de passe ne change pas.</span><button className="btn s p" type="submit">Enregistrer l&apos;identifiant</button></div>
                            </form>
                            <form action={definirAcces} className="cli-form">
                              <input type="hidden" name="slug" value={c.slug} /><input type="hidden" name="quoi" value="mot_de_passe" />
                              <ChoixMotDePasse id={`pa-${c.slug}`} titre="Changer le mot de passe" />
                              <div className="cli-form-pied"><span className="hint">Ses appareils seront déconnectés.</span><button className="btn s p" type="submit">Changer le mot de passe</button></div>
                            </form>
                            <div className="cli-danger">
                              {c.sessions > 0 && <form action={deconnecterClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">Déconnecter ses appareils</button></form>}
                              <form action={retirerAccesClient}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Retirer l&apos;accès</button></form>
                            </div>
                          </div>
                        </details>
                      ))}
                    </li>

                    {sesComptes.map((x) => (
                      <li key={x.id} className={`cli-pers${x.actif ? "" : " suspendu"}`}>
                        <div className="cli-pers-l">
                          <span className="cli-mono" aria-hidden="true">{initiales(x.nom ?? x.login)}</span>
                          <div className="cli-pers-id">
                            <strong>{x.nom ?? x.login}</strong>
                            <span><code>{x.login}</code>{!x.actif && <> · suspendu</>}{iamdm.actif && <> · ancien compte</>}</span>
                          </div>
                          <span className={`cli-droit ${x.droits}`}>{LIBELLE_DROITS[x.droits]}</span>
                          <span className="cli-vu">{x.sessions ? `${x.sessions} appareil${x.sessions > 1 ? "s" : ""}` : "aucun appareil"}<br />vu {fmtL(x.derniere)}</span>
                        </div>
                        {!iamdm.actif && <details className="cli-gerer">
                          <summary className="btn s">Gérer</summary>
                          <div className="cli-panneau">
                            <form action={droitsCompte} className="cli-form">
                              <input type="hidden" name="compte" value={x.id} />
                              <fieldset className="cli-choix">
                                <legend>Droits</legend>
                                <ChoixDroits nom={`droits`} valeur={x.droits} id={`dr-${x.id}`} />
                              </fieldset>
                              <div className="cli-form-pied"><span className="hint">S&apos;applique tout de suite, sans déconnexion.</span><button className="btn s p" type="submit">Enregistrer les droits</button></div>
                            </form>
                            <form action={motDePasseCompte} className="cli-form">
                              <input type="hidden" name="compte" value={x.id} />
                              <ChoixMotDePasse id={`pc-${x.id}`} titre="Nouveau mot de passe" />
                              <div className="cli-form-pied"><span className="hint">Changé le {fmtL(x.mdp_le)}. Ses appareils seront déconnectés.</span><button className="btn s p" type="submit">Changer le mot de passe</button></div>
                            </form>
                            <div className="cli-danger">
                              <form action={basculerCompte}><input type="hidden" name="compte" value={x.id} /><button className="btn s" type="submit">{x.actif ? "Suspendre" : "Réactiver"}</button></form>
                              <form action={supprimerCompte}><input type="hidden" name="compte" value={x.id} /><button className="btn s d" type="submit">Supprimer</button></form>
                            </div>
                          </div>
                        </details>}
                      </li>
                    ))}
                  </ul>

                  {!iamdm.actif && <details className="cli-ajout" open={ici && !!erreur && !!ERREURS_COMPTES[erreur]}>
                    <summary className="btn p">Ajouter une personne</summary>
                    <form action={creerCompte} className="cli-form cli-ajout-form" autoComplete="off">
                      <input type="hidden" name="slug" value={c.slug} />
                      <div className="cli-2">
                        <div><label htmlFor={`cn-${c.slug}`}>Nom de la personne</label><input id={`cn-${c.slug}`} name="nom" type="text" maxLength={80} placeholder="Yaël Benouaisch" autoComplete="off" /></div>
                        <div><label htmlFor={`cl-${c.slug}`}>Identifiant de connexion</label><input id={`cl-${c.slug}`} name="login" type="text" required minLength={3} placeholder="yael ou son adresse e-mail" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" /></div>
                      </div>
                      <fieldset className="cli-choix">
                        <legend>Droits</legend>
                        <ChoixDroits nom="droits" valeur="lecture" id={`nd-${c.slug}`} />
                      </fieldset>
                      <ChoixMotDePasse id={`np-${c.slug}`} titre="Mot de passe" />
                      <div className="cli-form-pied"><span className="hint">Envoyez l&apos;identifiant et l&apos;adresse par mail, le mot de passe par un autre canal.</span><button className="btn o" type="submit">Ajouter la personne</button></div>
                    </form>
                  </details>}
                </section>

                {/* ——— Connecteur Claude ——— */}
                <section className="cli-sec cli-tech" id={`connecteur-${c.slug}`} aria-labelledby={`cn-titre-${c.slug}`}>
                  {secretIci(["connecteur"])}
                  <div className="cli-tech-l">
                    <h3 id={`cn-titre-${c.slug}`}>Connecteur Claude</h3>
                    <p>{c.token_hint ? <><span className="cli-point ok" aria-hidden="true" />Relié par le jeton …{c.token_hint}, créé le {fmt(c.token_cree_le)}</> : <><span className="cli-point warn" aria-hidden="true" />Jeton lu dans la variable {tokenEnvName(c.slug)}</>}</p>
                  </div>
                  <details className="cli-gerer">
                    <summary className="btn s">Détails</summary>
                    <div className="cli-panneau">
                      <div className="cli-ligne"><span>Adresse</span><Copier valeur={`${origine}/api/mcp`} /></div>
                      <div className="cli-ligne"><span>Dernier usage</span><p>{c.derniere ? `Édition du ${fmtD(c.derniere.created_at)}` : "Aucun passage enregistré."}</p></div>
                      <p className="hint">Dans Claude, connecteur personnalisé avec la méthode « Clé API » et ce jeton. Renouveler seulement en cas de fuite : l&apos;ancien cesse aussitôt de fonctionner, et il faut recoller le nouveau dans Claude avant l&apos;édition suivante.</p>
                      <div className="cli-danger">
                        <form action={renouvelerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s" type="submit">{c.token_hint ? "Renouveler le jeton" : "Créer un jeton"}</button></form>
                        {c.token_hint && <form action={revoquerJeton}><input type="hidden" name="slug" value={c.slug} /><button className="btn s d" type="submit">Révoquer</button></form>}
                      </div>
                    </div>
                  </details>
                </section>
              </article>
            );
          })}

          <details className="cli-nouveau" open={!!erreur && !!ERREURS[erreur]}>
            <summary className="btn">Ajouter un client</summary>
            <form action={creerClient} className="cli-form">
              {erreur && ERREURS[erreur] && <div className="banner ko" role="alert">{ERREURS[erreur]}</div>}
              <div className="cli-2">
                <div><label htmlFor="nom">Nom de la société</label><input id="nom" name="nom" type="text" required /></div>
                <div><label htmlFor="slug">Code client (facultatif)</label><input id="slug" name="slug" type="text" placeholder="calculé depuis le nom" /></div>
              </div>
              <div><label htmlFor="site">Site web</label><input id="site" name="site" type="url" placeholder="https://" /></div>
              <div className="cli-form-pied"><span className="hint">Crée son espace avec une configuration de départ en brouillon et son jeton de connecteur, affiché une seule fois.</span><button className="btn p" type="submit">Créer le client</button></div>
            </form>
          </details>

          <Pitch titre="Echo en six points" sous="Ce que chaque client obtient, quel que soit son métier" points={pitchGenerique()} rapport={rapportGenerique()} />
          <Idees />
        </div></div>
      </main>
    </div>
  );
}

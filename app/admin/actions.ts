"use server";

import { planningPropre } from "@/lib/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { iamdm } from "@/lib/iamdm";
import { adresseSortie } from "@/lib/porte-iamdm";
import { checkPassword, clearSession, requireAdmin, requireEcriture, requireSuper, revokeAll, revokeCompte, revokePrincipal, setSession } from "@/lib/auth";
import { droitsValides, identifiantValide, MDP_MIN, normaliser } from "@/lib/comptes-regles";
import { COLS } from "@/lib/entreprise";
import { convertir, fenetre } from "@/lib/themes";
import { type Cfg, configParDefaut, discardDraft, publishDraft, restoreVersion, saveWorking, tenantBySlug, working } from "@/lib/config";
import { chiffrer, dechiffrer, hashPassword, randomPassword, randomToken, sha256 } from "@/lib/crypto";
import { envoyerMaintenant, URL_ROUTINE } from "@/lib/routine";
import { ajouterActions, ajouterEcheance, changerStatutAction, majDossier, modifierDossier as modifierDossierDb, prioriteOk, retirerEcheance } from "@/lib/decision";
import { ensureSchema, sql } from "@/lib/db";
import { ajouterPhrase, cleDe, titreDe, traiterSuggestion } from "@/lib/consignes";
import { restaurer } from "@/lib/sauvegarde";
import { chemin } from "@/lib/chemin";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** Adresse de retour limitée à la console (pas de redirection vers un autre site). */
const sur = (u: string) => (/^\/admin(\/[a-z0-9-]+)*$/.test(u) ? u : "/admin");
const num = (f: FormData, k: string, d: number) => {
  const n = Number(str(f, k));
  return Number.isFinite(n) && str(f, k) !== "" ? n : d;
};
const bool = (f: FormData, k: string) => f.get(k) === "on";
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const lines = (s: string) => s.split(/\n/).map((x) => x.trim()).filter(Boolean);

async function mutate(f: FormData, note: string, change: (cfg: Cfg) => void, back?: string) {
  const slug = str(f, "slug");
  await requireEcriture(slug);
  const t = await tenantBySlug(slug);
  if (!t) throw new Error("Client inconnu");
  const w = await working(t.id);
  const cfg: Cfg = structuredClone(w.v?.data ?? { schema_version: 1, entreprise: { nom: t.nom }, themes: [], destinataires: [] });
  change(cfg);
  await saveWorking(t.id, cfg, note);
  revalidatePath(`/admin/${slug}`, "layout");
  if (back) redirect(back);
}

export async function login(f: FormData) {
  // Une seule porte : branché sur IAMDM, l'ancien écran ne connecte plus personne.
  if (iamdm.actif) redirect("/secours");
  const session = await checkPassword(str(f, "password"), str(f, "username"));
  if (!session) redirect("/login?erreur=1");
  await setSession(session, f.get("souvenir") === "on");
  redirect(session.role === "client" ? `/admin/${session.slug}` : "/admin");
}

/** Entrée de secours : le mot de passe du super-administrateur seulement (session de 12 h, jamais « appareil de confiance »). */
export async function secours(f: FormData) {
  const session = await checkPassword(str(f, "password"));
  if (session?.role !== "super") redirect("/secours?erreur=1");
  await setSession(session, false);
  redirect("/admin");
}

/** Venu d'IAMDM : on sort aussi d'IAMDM (sa page de connexion). Sinon, retour à l'entrée d'Echo. */
export async function logout() {
  const suivi = await clearSession();
  redirect(suivi && iamdm.actif ? adresseSortie(iamdm.publique, iamdm.application, suivi) : iamdm.actif ? "/secours" : "/login");
}

/* ——— Dossier d'entreprise structuré ——— */
export async function saveEntreprise(f: FormData) {
  // Les tableaux éditables envoient du JSON ; on nettoie et on ignore les lignes vides.
  const table = (k: string): Record<string, string>[] => { try { const v = JSON.parse(str(f, k) || "[]"); return Array.isArray(v) ? v.map((r) => Object.fromEntries(Object.entries(r).map(([a, b]) => [a, String(b ?? "").trim().slice(0, 300)]))) : []; } catch { return []; } };
  await mutate(f, "Dossier d'entreprise modifié", (c) => {
    const garder = (k: keyof typeof COLS, cleObligatoire: string) => table(k).map((x) => Object.fromEntries(COLS[k].map((col) => [col, x[col] ?? ""]))).filter((x) => x[cleObligatoire]);
    const implantations = garder("implantations", "nom").map((x) => ({ ...x, ville: x.ville || x.nom }));
    const calendrier = garder("calendrier", "libelle").filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date)).sort((a, b) => a.date.localeCompare(b.date));
    const projets = garder("projets", "projet").sort((a, b) => (a.echeance || "9999").localeCompare(b.echeance || "9999"));
    c.entreprise = { ...c.entreprise, implantations, calendrier, projets,
      concurrents: garder("concurrents", "nom"), fournisseurs: garder("fournisseurs", "nom"), partenaires: garder("partenaires", "nom"), chiffres_cles: garder("chiffres_cles", "indicateur"),
      pages: garder("pages", "url").filter((x) => /^https?:\/\//i.test(x.url)),
      emetteurs: garder("emetteurs", "nom").map((x) => ({ ...x, site: x.site.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "").toLowerCase() })) };
  }, `/admin/${str(f, "slug")}/entreprise`);
}

export async function importerImplantations(f: FormData) {
  const t = await tenantFrom(f);
  // Générique : un fichier seed/<slug>-implantations.json [[nom, adresse, cp, ville], …] fourni au démarrage du client.
  let imp: string[][] = [];
  try { imp = (await import(`@/seed/${t.slug}-implantations.json`)).default as string[][]; } catch { redirect(`/admin/${t.slug}/entreprise`); }
  await mutate(f, `Implantations importées (${imp.length} centres)`, (c) => {
    c.entreprise = { ...c.entreprise, implantations: imp.map(([nom, adresse, cp, ville]) => ({ nom, adresse, cp, ville })) };
  }, `/admin/${t.slug}/entreprise`);
}

export async function saveReglages(f: FormData) {
  await mutate(f, "Réglages modifiés", (c) => {
    c.entreprise = { ...c.entreprise, nom: str(f, "entreprise_nom"), site: str(f, "entreprise_site"),
      secteur: str(f, "entreprise_secteur"), langue: str(f, "langue") || "fr", pays: str(f, "pays") || "FR" };
    c.planning = { ...c.planning, actif: bool(f, "actif"), jours: f.getAll("jours").map(String),
      heure: str(f, "heure"), fuseau: str(f, "fuseau") || "Europe/Paris", jour_recap: str(f, "jour_recap"), envoyer_si_vide: bool(f, "envoyer_si_vide") };
    c.collecte = { ...c.collecte, fraicheur_heures: num(f, "fraicheur_heures", 30),
      fraicheur_lundi_heures: num(f, "fraicheur_lundi_heures", 78), articles_par_theme: num(f, "articles_par_theme", 10),
      recherche_web: bool(f, "recherche_web"), recherches_web_max: num(f, "recherches_web_max", 30) };
    c.analyse = { ...c.analyse, score_min: num(f, "score_min", 3), max_articles: num(f, "max_articles", 15),
      essentiel_du_jour: bool(f, "essentiel_du_jour"), anti_repetition_jours: num(f, "anti_repetition_jours", 3),
      anti_repetition_recap_jours: num(f, "anti_repetition_recap_jours", 7) };
    c.alertes = { ...c.alertes, email: str(f, "alerte_email") };
  });
}

export async function saveIdentite(f: FormData) {
  const hex = (k: string, d: string) => (/^#[0-9a-f]{6}$/i.test(str(f, k)) ? str(f, k) : d);
  await mutate(f, "Identité du mail modifiée", (c) => {
    c.identite = { ...c.identite, nom_agent: str(f, "nom_agent") || "Echo", sous_titre: str(f, "sous_titre"), objet: str(f, "objet"),
      couleur_accent: hex("couleur_accent", "#FF6701"), couleur_bandeau: hex("couleur_bandeau", "#30395C"),
      couleur_texte: hex("couleur_texte", "#3B495B"), couleur_titre: hex("couleur_titre", "#212121"),
      police_titres: str(f, "police_titres") || "Arial", police_texte: str(f, "police_texte") || "Arial", url_logo: str(f, "url_logo") };
  }, `/admin/${str(f, "slug")}/identite`);
}

export async function saveTheme(f: FormData) {
  const id = str(f, "id") || `t${Date.now().toString(36)}`;
  await mutate(f, `Thème « ${str(f, "nom")} » enregistré`, (c) => {
    convertir(c);
    const t = { id, nom: str(f, "nom"), actif: bool(f, "actif"), priorite: str(f, "priorite") === "haute" ? "haute" : "normale", fenetre_jours: fenetre(str(f, "fenetre_jours")) };
    const i = c.themes.findIndex((x: Cfg) => x.id === id);
    if (i >= 0) c.themes[i] = { ...c.themes[i], ...t };
    else c.themes.push({ ...t, anciens_noms: [], recherches: [] });
  }, `/admin/${str(f, "slug")}/themes#th-${id}`);
}

export async function toggleTheme(f: FormData) {
  await mutate(f, "Thème activé ou désactivé", (c) => {
    convertir(c);
    const t = (c.themes ?? []).find((x: Cfg) => x.id === str(f, "id"));
    if (t) t.actif = !t.actif;
  });
}

export async function saveRecherche(f: FormData) {
  const tid = str(f, "theme");
  const rid = str(f, "id") || `r${Date.now().toString(36)}`;
  await mutate(f, `Recherche « ${str(f, "nom")} » enregistrée`, (c) => {
    convertir(c);
    const r = { id: rid, nom: str(f, "nom"), actif: bool(f, "actif"), priorite: str(f, "priorite") === "haute" ? "haute" : "normale",
      mots_cles: list(str(f, "mots_cles")), precision: list(str(f, "precision")), exclure: list(str(f, "exclure")),
      auto: ["concurrents", "fournisseurs", "partenaires"].includes(str(f, "auto")) ? str(f, "auto") : "" };
    // Retirée de son thème d'origine si elle change de thème, puis placée dans le thème choisi.
    let place = false;
    for (const t of c.themes as Cfg[]) {
      const i = (t.recherches as Cfg[]).findIndex((x) => x.id === rid);
      if (t.id === tid) { if (i >= 0) t.recherches[i] = r; else t.recherches.push(r); place = true; }
      else if (i >= 0) t.recherches.splice(i, 1);
    }
    if (!place) throw new Error("Thème inconnu");
  }, `/admin/${str(f, "slug")}/themes#th-${tid}`);
}

export async function toggleRecherche(f: FormData) {
  await mutate(f, "Recherche activée ou désactivée", (c) => {
    convertir(c);
    for (const t of c.themes as Cfg[]) { const r = (t.recherches as Cfg[]).find((x) => x.id === str(f, "id")); if (r) r.actif = r.actif === false; }
  });
}

export async function deleteRecherche(f: FormData) {
  await mutate(f, "Recherche supprimée", (c) => {
    convertir(c);
    for (const t of c.themes as Cfg[]) t.recherches = (t.recherches as Cfg[]).filter((x) => x.id !== str(f, "id"));
  }, `/admin/${str(f, "slug")}/themes`);
}

export async function saveSources(f: FormData) {
  await mutate(f, "Sources modifiées", (c) => {
    convertir(c);
    let lignes: Record<string, string>[] = [];
    try { const v = JSON.parse(str(f, "sources") || "[]"); if (Array.isArray(v)) lignes = v; } catch { /* liste vide */ }
    const vus = new Set<string>();
    c.sources = lignes.map((x) => ({ url: String(x.url ?? "").trim(), nom: String(x.nom ?? "").trim().slice(0, 80),
      actif: !/^non/i.test(String(x.actif ?? "").trim()), filtre: /pertinent/i.test(String(x.filtre ?? "")) ? "pertinent" : "tout",
      exclure: String(x.exclure ?? "").split(",").map((y) => y.trim()).filter(Boolean), fenetre_jours: /jamais/i.test(String(x.fenetre ?? "")) ? 14 : 0 }))
      .filter((x) => /^https?:\/\//i.test(x.url) && !vus.has(x.url) && vus.add(x.url));
  }, `/admin/${str(f, "slug")}/sources`);
}

export async function deleteTheme(f: FormData) {
  await mutate(f, "Thème supprimé", (c) => {
    convertir(c);
    c.themes = (c.themes ?? []).filter((x: Cfg) => x.id !== str(f, "id"));
    for (const d of c.destinataires ?? []) if (Array.isArray(d.themes)) d.themes = d.themes.filter((x: string) => x !== str(f, "id"));
  }, `/admin/${str(f, "slug")}/themes`);
}

export async function saveDestinataire(f: FormData) {
  const id = str(f, "id") || `d${Date.now().toString(36)}`;
  await mutate(f, `Destinataire « ${str(f, "nom")} » enregistré`, (c) => {
    const tous = bool(f, "tous");
    const d = { id, nom: str(f, "nom"), email: str(f, "email"), actif: bool(f, "actif"), role: str(f, "role"),
      format: str(f, "format") || "complet", themes: tous ? "tous" : f.getAll("themes").map(String),
      // Rythme propre au lecteur (jours de réception) ; null = il suit le planning général.
      planning: planningPropre(str(f, "rythme"), f.getAll("jours_lecteur").map(String)) };
    c.destinataires = c.destinataires ?? [];
    const i = c.destinataires.findIndex((x: Cfg) => x.id === id);
    if (i >= 0) c.destinataires[i] = { ...c.destinataires[i], ...d };
    else c.destinataires.push(d);
  }, `/admin/${str(f, "slug")}/destinataires`);
}

export async function deleteDestinataire(f: FormData) {
  await mutate(f, "Destinataire supprimé", (c) => {
    c.destinataires = (c.destinataires ?? []).filter((x: Cfg) => x.id !== str(f, "id"));
  }, `/admin/${str(f, "slug")}/destinataires`);
}

export async function saveConsignes(f: FormData) {
  await mutate(f, "Consignes modifiées", (c) => {
    const out: Cfg = {};
    // Un champ vidé supprime la consigne (les fiches essentielles s'affichent même vides).
    for (const [k, v] of f.entries()) if (k.startsWith("c_") && String(v).trim()) out[k.slice(2)] = String(v).trim();
    // Nouvelle consigne : un titre en clair (ou, pour les anciens formulaires, un nom court).
    const nk = cleDe(str(f, "nouvelle_titre") || str(f, "nouvelle_cle"));
    if (nk && str(f, "nouvelle_valeur")) {
      out[nk] = ajouterPhrase(out[nk], str(f, "nouvelle_valeur"));
      if (str(f, "nouvelle_titre")) c.consignes_titres = { ...(c.consignes_titres ?? {}), [nk]: str(f, "nouvelle_titre").slice(0, 80) };
    }
    c.consignes = out;
    // Les titres des consignes supprimées disparaissent avec elles.
    if (c.consignes_titres) c.consignes_titres = Object.fromEntries(Object.entries(c.consignes_titres).filter(([k]) => k in out));
  }, `/admin/${str(f, "slug")}/consignes?ok=1`);
}
/** Suggestion d'Echo acceptée : la phrase est ajoutée à la consigne, dans le brouillon. */
export async function accepterSuggestion(f: FormData) {
  const t = await tenantFrom(f);
  const s = await traiterSuggestion(t.id, Number(str(f, "id")), "acceptee");
  if (s) await mutate(f, `Suggestion d'Echo ajoutée à « ${titreDe(s.cle, (await working(t.id)).v?.data)} »`, (c) => { c.consignes = { ...(c.consignes ?? {}), [s.cle]: ajouterPhrase(c.consignes?.[s.cle], s.texte) }; });
  revalidatePath(`/admin/${t.slug}`, "layout");
  redirect(`/admin/${t.slug}/consignes?ajout=${encodeURIComponent(s?.cle ?? "")}#c-${s?.cle ?? ""}`);
}
export async function ignorerSuggestion(f: FormData) {
  const t = await tenantFrom(f);
  await traiterSuggestion(t.id, Number(str(f, "id")), "ignoree");
  revalidatePath(`/admin/${t.slug}/consignes`);
  redirect(`/admin/${t.slug}/consignes`);
}

async function tenantFrom(f: FormData) {
  await requireEcriture(str(f, "slug"));
  const t = await tenantBySlug(str(f, "slug"));
  if (!t) throw new Error("Client inconnu");
  return t;
}

export async function publish(f: FormData) {
  const t = await tenantFrom(f);
  await publishDraft(t.id);
  revalidatePath(`/admin/${t.slug}`, "layout");
}

export async function discard(f: FormData) {
  const t = await tenantFrom(f);
  await discardDraft(t.id);
  revalidatePath(`/admin/${t.slug}`, "layout");
}

export async function restore(f: FormData) {
  const t = await tenantFrom(f);
  await restoreVersion(t.id, num(f, "version", 0));
  revalidatePath(`/admin/${t.slug}`, "layout");
}

/** Restauration d'une sauvegarde téléchargée depuis Réglages (configuration en brouillon, données reprises si le client est vide). */
export async function restaurerSauvegarde(f: FormData) {
  const slug = str(f, "slug");
  await requireEcriture(slug);
  const t = await tenantBySlug(slug);
  if (!t) throw new Error("Client inconnu");
  const fichier = f.get("fichier");
  let msg = "ko";
  if (fichier instanceof File && fichier.size > 0 && fichier.size < 20e6) {
    try {
      const b = await restaurer(t.id, JSON.parse(await fichier.text()));
      msg = `ok.${b.historique}.${b.executions}.${b.dossiers}.${b.actions}.${b.avis}`;
    } catch { msg = "ko"; }
  }
  revalidatePath(`/admin/${slug}`, "layout");
  redirect(`/admin/${slug}/reglages?sauvegarde=${msg}`);
}

export async function saveTendances(f: FormData) {
  await mutate(f, "Sensibilité des tendances émergentes modifiée", (c) => {
    c.analyse = { ...(c.analyse ?? {}), tendances: { actif: bool(f, "actif"), minimum: Math.min(10, Math.max(2, Math.round(num(f, "minimum", 3)))), sources_min: Math.min(5, Math.max(1, Math.round(num(f, "sources_min", 2)))), facteur: Math.min(5, Math.max(1.2, num(f, "facteur", 2))) } };
  }, `/admin/${str(f, "slug")}/tendances`);
}

export async function setPriorite(f: FormData) {
  await mutate(f, "Priorité d'un thème modifiée", (c) => {
    convertir(c);
    const t = (c.themes ?? []).find((x: Cfg) => x.id === str(f, "id"));
    if (t) t.priorite = str(f, "priorite") === "haute" ? "haute" : "normale";
  });
}

/* ---------- Gestion des clients (super-administrateur) ---------- */

const FLASH = "echo_secret";

/** Le secret n'est montré qu'une fois : il transite par un cookie court, lu par la page Clients. */
async function flash(label: string, valeur: string, slug?: string, bloc?: "acces" | "connecteur" | "comptes") {
  (await cookies()).set(FLASH, Buffer.from(JSON.stringify({ label, valeur, slug, bloc })).toString("base64url"), {
    httpOnly: true, secure: true, sameSite: "strict", path: chemin("/admin/clients"), maxAge: 300,
  });
}

export async function oublierSecret(f?: FormData) {
  await requireSuper();
  (await cookies()).delete({ name: FLASH, path: chemin("/admin/clients") });
  const ancre = f ? String(f.get("ancre") ?? "") : "";
  redirect(`/admin/clients${/^#[a-z]+-[a-z0-9-]+$/.test(ancre) ? ancre : ""}`);
}

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export async function creerClient(f: FormData) {
  await requireSuper();
  await ensureSchema();
  const nom = str(f, "nom");
  const slug = slugify(str(f, "slug") || nom);
  if (!nom || !slug || slug === "clients") redirect("/admin/clients?erreur=nom");
  if (await tenantBySlug(slug)) redirect("/admin/clients?erreur=existe");
  const token = randomToken(24);
  const rows = (await sql()`INSERT INTO tenants (slug, nom, token_hash, token_hint, token_cree_le)
    VALUES (${slug}, ${nom}, ${sha256(token)}, ${token.slice(-4)}, now()) RETURNING id`) as { id: number }[];
  await saveWorking(rows[0].id, configParDefaut(nom, str(f, "site")), "Configuration de départ, à compléter");
  await flash(`Jeton du connecteur pour ${nom} (en-tête Authorization : Bearer …)`, token);
  revalidatePath("/admin/clients");
  redirect("/admin/clients");
}

export async function renouvelerJeton(f: FormData) {
  await requireSuper();
  const t = await tenantBySlug(str(f, "slug"));
  if (!t) redirect("/admin/clients");
  const token = randomToken(24);
  await sql()`UPDATE tenants SET token_hash = ${sha256(token)}, token_hint = ${token.slice(-4)}, token_cree_le = now() WHERE id = ${t.id}`;
  await flash(`Jeton du connecteur Claude pour ${t.nom} : collez-le dans le connecteur Echo de Claude maintenant, l'ancien ne fonctionne plus`, token, t.slug, "connecteur");
  revalidatePath("/admin/clients");
  redirect(`/admin/clients#connecteur-${t.slug}`);
}

export async function revoquerJeton(f: FormData) {
  await requireSuper();
  await sql()`UPDATE tenants SET token_hash = NULL, token_hint = NULL, token_cree_le = NULL WHERE slug = ${str(f, "slug")}`;
  revalidatePath("/admin/clients");
  redirect("/admin/clients");
}

/** Identifiant de connexion d'un client : lettres, chiffres, point, tiret ; unique parmi les clients. */

export async function accesClient(f: FormData) {
  await requireSuper();
  const t = await tenantBySlug(str(f, "slug"));
  if (!t) redirect("/admin/clients");
  const pw = randomPassword();
  const { salt, hash } = hashPassword(pw);
  await sql()`UPDATE tenants SET admin_salt = ${salt}, admin_hash = ${hash}, admin_mdp_enc = ${chiffrer(pw)}, admin_mdp_le = now(), admin_login = coalesce(admin_login, slug) WHERE id = ${t.id}`;
  await revokePrincipal(t.slug);
  await flash(`Mot de passe de la console pour ${t.nom} : à transmettre à part, il ne sera plus affiché`, pw, t.slug, "acces");
  revalidatePath("/admin/clients");
  redirect(`/admin/clients#acces-${t.slug}`);
}

/** Identifiant et/ou mot de passe choisis par l'administrateur. */
/** Mot de passe console d'un client, pour l'administrateur général seulement (affichage ou copie à la demande). */
export async function revelerMotDePasse(slug: string): Promise<string | null> {
  await requireSuper();
  const r = (await sql()`SELECT admin_mdp_enc FROM tenants WHERE slug = ${slug}`) as { admin_mdp_enc: string | null }[];
  return r[0]?.admin_mdp_enc ? dechiffrer(r[0].admin_mdp_enc) : null;
}

export async function definirAcces(f: FormData) {
  await requireSuper();
  if (str(f, "quoi") === "mot_de_passe" && str(f, "mdp_mode") === "generer") return accesClient(f);
  const t = await tenantBySlug(str(f, "slug"));
  if (!t) redirect("/admin/clients");
  const ancre = `#acces-${t.slug}`;
  // Un formulaire ne touche qu'à ce qu'il porte : l'identifiant d'un côté, le mot de passe de l'autre.
  // L'identifiant garde la casse saisie (affichage) ; la connexion, elle, ne tient pas compte des majuscules.
  const id = str(f, "quoi") === "mot_de_passe" ? "" : (str(f, "nouvel_identifiant") || str(f, "identifiant")).trim();
  const avant = ((await sql()`SELECT coalesce(admin_login, slug) AS l FROM tenants WHERE id = ${t.id}`) as { l: string }[])[0]?.l ?? "";
  const pw = str(f, "mot_de_passe").trim();
  const pw2 = str(f, "confirmation").trim();
  if (id) {
    if (!identifiantValide(id.toLowerCase())) redirect(`/admin/clients?erreur=identifiant&client=${t.slug}${ancre}`);
    const pris = (await sql()`SELECT 1 FROM tenants WHERE (lower(admin_login) = ${id.toLowerCase()} OR slug = ${id.toLowerCase()}) AND id <> ${t.id}
      UNION ALL SELECT 1 FROM comptes WHERE lower(login) = ${id.toLowerCase()}`) as unknown[];
    if (pris.length) redirect(`/admin/clients?erreur=identifiant_pris&client=${t.slug}${ancre}`);
  }
  if (pw) {
    if (pw.length < MDP_MIN) redirect(`/admin/clients?erreur=mdp_court&client=${t.slug}${ancre}`);
    if (pw !== pw2) redirect(`/admin/clients?erreur=mdp_diff&client=${t.slug}${ancre}`);
    const { salt, hash } = hashPassword(pw);
    await sql()`UPDATE tenants SET admin_salt = ${salt}, admin_hash = ${hash}, admin_mdp_enc = ${chiffrer(pw)}, admin_mdp_le = now(), admin_login = coalesce(${id || null}, admin_login, slug) WHERE id = ${t.id}`;
    await revokePrincipal(t.slug);
  } else if (id) {
    await sql()`UPDATE tenants SET admin_login = ${id} WHERE id = ${t.id}`;
  }
  revalidatePath("/admin/clients");
  redirect(`/admin/clients?ok=${pw ? "mdp" : id && id !== avant ? "identifiant" : "inchange"}&client=${t.slug}${ancre}`);
}

export async function deconnecterClient(f: FormData) {
  await requireSuper();
  const slug = str(f, "slug");
  await revokeAll("client", slug);
  revalidatePath("/admin/clients");
  redirect(`/admin/clients?ok=deconnecte&client=${slug}#acces-${slug}`);
}

export async function retirerAccesClient(f: FormData) {
  await requireSuper();
  await sql()`UPDATE tenants SET admin_salt = NULL, admin_hash = NULL, admin_mdp_enc = NULL, admin_mdp_le = NULL WHERE slug = ${str(f, "slug")}`;
  await revokePrincipal(str(f, "slug"));
  revalidatePath("/admin/clients");
  redirect(`/admin/clients#acces-${str(f, "slug")}`);
}

export async function basculerClient(f: FormData) {
  await requireSuper();
  await sql()`UPDATE tenants SET actif = NOT actif WHERE slug = ${str(f, "slug")}`;
  await revokeAll("client", str(f, "slug"));
  revalidatePath("/admin/clients");
  redirect("/admin/clients");
}

/** Appareils connectés : déconnecter un appareil précis, ou tous sauf celui-ci. */
export async function revoquerAppareil(f: FormData) {
  const s = await requireAdmin();
  const id = str(f, "id");
  const slug = s.role === "client" ? s.slug : null;
  const compte = s.role === "client" ? s.compte ?? null : null;
  await sql()`UPDATE sessions SET revoked_at = now() WHERE id = ${id} AND role = ${s.role} AND (${slug}::text IS NULL OR slug = ${slug})
    AND (${s.role} = 'super' OR compte_id IS NOT DISTINCT FROM ${compte}::int)`;
  if (id === s.sid) { await clearSession(); redirect(iamdm.actif ? "/secours" : "/login"); }
  const retour = sur(str(f, "retour"));
  revalidatePath(retour);
  redirect(retour);
}

export async function deconnecterAutres(f: FormData) {
  const s = await requireAdmin();
  // Venu d'IAMDM : les autres sessions appartiennent à d'autres personnes, rien à fermer.
  if (s.iamdm) { /* rien */ }
  else if (s.role === "super") await revokeAll("super", null, s.sid);
  else if (s.compte) await revokeCompte(s.compte, s.sid);
  else await revokePrincipal(s.slug, s.sid);
  const retour = sur(str(f, "retour"));
  revalidatePath(retour);
  redirect(retour);
}

/* ——— Historique : supprimer, tout effacer, noter la pertinence ——— */

/** Retour sur la page historique en gardant tri et filtre. */
function retourHistorique(f: FormData, slug: string) {
  const base = `/admin/${slug}/editions`;
  const r = str(f, "retour");
  return r.startsWith(base) && /^[\w\/?=&.-]*$/.test(r) ? r : `${base}?vue=articles`;
}

export async function supprimerArticle(f: FormData) {
  const t = await tenantFrom(f);
  const id = Number(str(f, "id"));
  if (Number.isInteger(id)) await sql()`DELETE FROM historique WHERE id = ${id} AND tenant_id = ${t.id}`;
  revalidatePath(`/admin/${t.slug}/editions`);
  redirect(retourHistorique(f, t.slug));
}

export async function viderHistorique(f: FormData) {
  const t = await tenantFrom(f);
  if (str(f, "confirme") !== t.slug) redirect(`/admin/${t.slug}/editions?vue=articles&erreur=confirmation`);
  await sql()`DELETE FROM historique WHERE tenant_id = ${t.id}`;
  revalidatePath(`/admin/${t.slug}/editions`);
  redirect(`/admin/${t.slug}/editions?vue=articles&vide=1`);
}

/** Note de pertinence donnée dans la console : stockée comme un avis de lecteur, donc lue par Echo (echo_lire_avis). Un second clic sur la même note l'annule. */
export async function noterArticle(f: FormData) {
  const t = await tenantFrom(f);
  const id = Number(str(f, "id"));
  const v = str(f, "valeur") === "utile" ? "utile" : "hors_sujet";
  if (!Number.isInteger(id)) redirect(retourHistorique(f, t.slug));
  const rows = (await sql()`SELECT titre, url, theme FROM historique WHERE id = ${id} AND tenant_id = ${t.id}`) as { titre: string; url: string | null; theme: string | null }[];
  if (rows.length) {
    const lienId = `console-${id}`;
    await sql()`INSERT INTO avis_liens (id, tenant_id, email, titre, url, theme, mode)
      VALUES (${lienId}, ${t.id}, 'console', ${rows[0].titre}, ${rows[0].url}, ${rows[0].theme}, 'reel')
      ON CONFLICT (id) DO UPDATE SET created_at = now()`;
    const actuel = (await sql()`SELECT valeur FROM avis WHERE lien_id = ${lienId}`) as { valeur: string }[];
    if (actuel[0]?.valeur === v) await sql()`DELETE FROM avis WHERE lien_id = ${lienId}`;
    else await sql()`INSERT INTO avis (lien_id, tenant_id, valeur) VALUES (${lienId}, ${t.id}, ${v})
      ON CONFLICT (lien_id) DO UPDATE SET valeur = EXCLUDED.valeur, updated_at = now()`;
  }
  revalidatePath(`/admin/${t.slug}/editions`);
  revalidatePath(`/admin/${t.slug}/retours`);
  redirect(retourHistorique(f, t.slug));
}

/* ——— Envoi immédiat (déclenchement de la tâche Claude du client) ——— */

export async function configurerEnvoiImmediat(f: FormData) {
  await requireSuper();
  const slug = str(f, "slug");
  // Saisie tolérante : espaces et retours à la ligne retirés (jeton affiché sur deux lignes), schéma, « / » final et paramètres normalisés.
  let url = str(f, "routine_url").replace(/\s+/g, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  url = url.replace(/^http:\/\//i, "https://");
  if (/\/routines\/[A-Za-z0-9_-]+$/.test(url)) url += "/fire";
  const token = str(f, "routine_token").replace(/\s+/g, "").replace(/^Bearer/i, "").replace(/^["']|["']$/g, "");
  const dest = `/admin/${slug}/destinataires`;
  if (!URL_ROUTINE.test(url)) redirect(`${dest}?routine=url`);
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(token)) redirect(`${dest}?routine=cle`);
  await sql()`UPDATE tenants SET routine_url = ${url}, routine_token_enc = ${chiffrer(token)}, routine_hint = ${token.slice(-4)} WHERE slug = ${slug}`;
  revalidatePath(dest);
  redirect(`${dest}?routine=ok`);
}

export async function retirerEnvoiImmediat(f: FormData) {
  await requireSuper();
  await sql()`UPDATE tenants SET routine_url = NULL, routine_token_enc = NULL, routine_hint = NULL WHERE slug = ${str(f, "slug")}`;
  revalidatePath(`/admin/${str(f, "slug")}/destinataires`);
  redirect(`/admin/${str(f, "slug")}/destinataires?routine=retire`);
}

export async function envoyerEdition(f: FormData) {
  const t = await tenantFrom(f);
  const s = await requireEcriture(t.slug);
  if (str(f, "confirme") !== "on") redirect(`/admin/${t.slug}${str(f, "selection") === "1" ? "/destinataires" : ""}?envoi=confirmer`);
  // Sélection éventuelle (page Destinataires) : uniquement des destinataires actifs de la configuration publiée.
  const choisis = f.getAll("dest").map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  let emails: string[] | undefined;
  let fiches: Cfg[] | undefined;
  if (str(f, "selection") === "1") {
    const w = await working(t.id);
    const connus = new Map((((w.v?.data?.destinataires ?? []) as Cfg[])).filter((d) => d.email).map((d) => [String(d.email).trim().toLowerCase(), d]));
    fiches = choisis.filter((e) => connus.has(e)).map((e) => ({ ...connus.get(e), email: e, actif: true }));
    emails = fiches.map((d) => d.email as string);
    if (!emails.length) redirect(`/admin/${t.slug}/destinataires?envoi=vide`);
  }
  const r = await envoyerMaintenant(t.id, s.role === "super" ? "l'administrateur" : "l'administrateur du client", emails, fiches);
  const q = new URLSearchParams(r.ok ? { envoi: "ok", ...(r.session_url ? { suivi: r.session_url } : {}) } : { envoi: "ko", msg: r.erreur });
  redirect(`/admin/${t.slug}${str(f, "selection") === "1" ? "/destinataires" : ""}?${q.toString()}`);
}

/* ——— Dossiers suivis et actions (console) ——— */
const versDossier = (slug: string, id: number | string, ancre = "") => `/admin/${slug}/dossiers/${id}${ancre}`;
const revalDossiers = (slug: string) => { revalidatePath(`/admin/${slug}/dossiers`, "layout"); revalidatePath(`/admin/${slug}`); };
async function dossierDe(f: FormData) {
  const t = await tenantFrom(f);
  const id = Number(str(f, "id"));
  const d = (await sql()`SELECT id, nom FROM dossiers WHERE id = ${id} AND tenant_id = ${t.id}`) as { id: number; nom: string }[];
  if (!d.length) redirect(`/admin/${t.slug}/dossiers`);
  return { t, id, nom: d[0].nom };
}
export async function creerDossier(f: FormData) {
  const t = await tenantFrom(f);
  const nom = str(f, "nom");
  if (!nom) redirect(`/admin/${t.slug}/dossiers`);
  const r = await majDossier(t.id, { nom, description: str(f, "description") || undefined, origine: "console" });
  // Recréer dans la console un sujet refusé ou clos le remet en suivi.
  if (r.statut !== "ouvert") await modifierDossierDb(t.id, r.id, { statut: "ouvert" });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, r.id));
}
export async function ajouterEtape(f: FormData) {
  const { t, id, nom } = await dossierDe(f);
  if (str(f, "texte")) await majDossier(t.id, { nom, etape: { texte: str(f, "texte"), date: str(f, "date") || undefined, url: /^https?:\/\//.test(str(f, "url")) ? str(f, "url") : undefined } });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id, "#chronologie"));
}
/** Suivre (accepter une proposition, rouvrir), clore ou refuser un dossier. */
export async function statutDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  const v = str(f, "statut");
  const statut = v === "clos" ? "clos" : v === "refuse" ? "refuse" : "ouvert";
  await modifierDossierDb(t.id, id, { statut });
  revalDossiers(t.slug);
  redirect(str(f, "retour") === "liste" || statut === "refuse" ? `/admin/${t.slug}/dossiers${statut === "refuse" ? "?refuse=1" : ""}` : versDossier(t.slug, id));
}
export async function reglagesDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  const r = await modifierDossierDb(t.id, id, {
    nom: str(f, "nom") || undefined,
    description: str(f, "description"),
    priorite: prioriteOk(str(f, "priorite")),
    themes: f.getAll("themes").map(String).filter(Boolean),
  });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id, r.ok ? "?ok=reglages" : `?erreur=${encodeURIComponent(r.erreur)}`));
}
export async function positionDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  await modifierDossierDb(t.id, id, { position: str(f, "position") });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id, "?ok=position"));
}
export async function prioriteDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  await modifierDossierDb(t.id, id, { priorite: prioriteOk(str(f, "priorite")) });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id));
}
export async function echeanceDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  if (str(f, "retirer")) await retirerEcheance(t.id, id, str(f, "retirer"));
  else await ajouterEcheance(t.id, id, { date: str(f, "date"), libelle: str(f, "libelle") });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id, "#echeances"));
}
/** Thèmes d'un dossier suivi : aucun coché = déduits des articles rattachés. */
export async function saveThemesDossier(f: FormData) {
  const { t, id } = await dossierDe(f);
  await modifierDossierDb(t.id, id, { themes: f.getAll("themes").map(String).filter(Boolean) });
  revalDossiers(t.slug);
  redirect(versDossier(t.slug, id));
}
/** Retours des lecteurs : corriger un avis (utile ↔ hors sujet), l'effacer, ou effacer tous les avis d'un lecteur. Echo n'en tient plus compte dès l'édition suivante. */
export async function modifierAvis(f: FormData) {
  const t = await tenantFrom(f);
  const v = str(f, "valeur") === "utile" ? "utile" : "hors_sujet";
  await sql()`UPDATE avis SET valeur = ${v}, updated_at = now() WHERE lien_id = ${str(f, "lien")} AND tenant_id = ${t.id}`;
  revalidatePath(`/admin/${t.slug}`, "layout");
  redirect(`/admin/${t.slug}/retours?jours=${str(f, "jours") || 30}${/^[a-z]+$/.test(str(f, "tri")) ? `&tri=${str(f, "tri")}&sens=${str(f, "sens") === "asc" ? "asc" : "desc"}` : ""}#avis`);
}
export async function supprimerAvis(f: FormData) {
  const t = await tenantFrom(f);
  await sql()`DELETE FROM avis WHERE lien_id = ${str(f, "lien")} AND tenant_id = ${t.id}`;
  revalidatePath(`/admin/${t.slug}`, "layout");
  redirect(`/admin/${t.slug}/retours?jours=${str(f, "jours") || 30}${/^[a-z]+$/.test(str(f, "tri")) ? `&tri=${str(f, "tri")}&sens=${str(f, "sens") === "asc" ? "asc" : "desc"}` : ""}#avis`);
}
export async function supprimerAvisLecteur(f: FormData) {
  const t = await tenantFrom(f);
  const email = str(f, "email").toLowerCase();
  if (email) await sql()`DELETE FROM avis a USING avis_liens l WHERE l.id = a.lien_id AND a.tenant_id = ${t.id} AND lower(coalesce(l.email, '')) = ${email}`;
  revalidatePath(`/admin/${t.slug}`, "layout");
  redirect(`/admin/${t.slug}/retours?jours=${str(f, "jours") || 30}`);
}

export async function creerAction(f: FormData) {
  const t = await tenantFrom(f);
  if (str(f, "titre")) await ajouterActions(t.id, [{ titre: str(f, "titre"), responsable: str(f, "responsable") || undefined, echeance: str(f, "echeance") || undefined, enjeu: str(f, "enjeu") || undefined }]);
  revalidatePath(`/admin/${t.slug}/actions`);
  redirect(`/admin/${t.slug}/actions`);
}
export async function statutAction(f: FormData) {
  const t = await tenantFrom(f);
  const s = str(f, "statut");
  await changerStatutAction(t.id, Number(str(f, "id")), s === "faite" ? "faite" : s === "ecartee" ? "ecartee" : "ouverte");
  revalidatePath(`/admin/${t.slug}/actions`);
  const r = str(f, "retour");
  redirect(r.startsWith(`/admin/${t.slug}/actions`) ? r : `/admin/${t.slug}/actions`);
}

/* ——— Idées d'amélioration des performances (super-administrateur) ——— */

export async function ajouterIdee(f: FormData) {
  await requireSuper();
  const titre = str(f, "titre").slice(0, 200);
  if (titre) await sql()`INSERT INTO idees (titre, detail, origine) VALUES (${titre}, ${str(f, "detail").slice(0, 2000) || null}, 'manuel')`;
  revalidatePath("/admin", "layout");
  redirect(sur(str(f, "back")) + "#idees");
}

export async function statutIdee(f: FormData) {
  await requireSuper();
  const statut = str(f, "statut");
  const id = Number(str(f, "id"));
  if (["a_etudier", "retenue", "ecartee", "faite"].includes(statut) && Number.isInteger(id)) await sql()`UPDATE idees SET statut = ${statut} WHERE id = ${id}`;
  revalidatePath("/admin", "layout");
  redirect(sur(str(f, "back")) + "#idees");
}

export async function supprimerIdee(f: FormData) {
  await requireSuper();
  const id = Number(str(f, "id"));
  if (Number.isInteger(id)) await sql()`DELETE FROM idees WHERE id = ${id}`;
  revalidatePath("/admin", "layout");
  redirect(sur(str(f, "back")) + "#idees");
}

/* ——— Comptes nommés d'un client (super-administrateur) ——— */

/** Mot de passe saisi (« Le choisir ») ou généré (« Le générer pour moi »). Erreur : clé du message à afficher. */
function motDePasseDuFormulaire(f: FormData): { pw: string; genere: boolean } | { erreur: "mdp_court" | "mdp_diff" } {
  if (str(f, "mdp_mode") !== "choisir") return { pw: randomPassword(), genere: true };
  const pw = str(f, "mot_de_passe").trim();
  if (pw.length < MDP_MIN) return { erreur: "mdp_court" };
  if (pw !== str(f, "confirmation").trim()) return { erreur: "mdp_diff" };
  return { pw, genere: false };
}

const retourComptes = (slug: string, q = "") => `/admin/clients${q ? `?${q}&client=${slug}` : ""}#comptes-${slug}`;

async function compteDe(f: FormData) {
  await requireSuper();
  const id = Number(str(f, "compte"));
  const r = (await sql()`SELECT c.id, c.login, c.nom, t.slug FROM comptes c JOIN tenants t ON t.id = c.tenant_id WHERE c.id = ${id}`) as { id: number; login: string; nom: string | null; slug: string }[];
  if (!r.length) redirect("/admin/clients");
  return r[0];
}

/** Nouveau compte : identifiant choisi, droits « modifier » ou « lecture », mot de passe généré et montré une seule fois. */
export async function creerCompte(f: FormData) {
  await requireSuper();
  const t = await tenantBySlug(str(f, "slug"));
  if (!t) redirect("/admin/clients");
  const login = str(f, "login").trim();
  const id = normaliser(login);
  if (!identifiantValide(id)) redirect(retourComptes(t.slug, "erreur=compte_identifiant"));
  const pris = (await sql()`SELECT 1 FROM comptes WHERE lower(login) = ${id}
    UNION ALL SELECT 1 FROM tenants WHERE lower(admin_login) = ${id} OR slug = ${id}`) as unknown[];
  if (pris.length) redirect(retourComptes(t.slug, "erreur=compte_pris"));
  const m = motDePasseDuFormulaire(f);
  if ("erreur" in m) redirect(retourComptes(t.slug, `erreur=compte_${m.erreur}`));
  const { salt, hash } = hashPassword(m.pw);
  await sql()`INSERT INTO comptes (tenant_id, login, nom, droits, salt, hash) VALUES (${t.id}, ${login}, ${str(f, "nom").trim().slice(0, 80) || null}, ${droitsValides(str(f, "droits"))}, ${salt}, ${hash})`;
  if (m.genere) await flash(`Mot de passe de ${login} : à transmettre à part, il ne sera plus affiché`, m.pw, t.slug, "comptes");
  revalidatePath("/admin/clients");
  redirect(retourComptes(t.slug, m.genere ? "" : "ok=compte_cree"));
}

export async function motDePasseCompte(f: FormData) {
  const c = await compteDe(f);
  const m = motDePasseDuFormulaire(f);
  if ("erreur" in m) redirect(retourComptes(c.slug, `erreur=compte_${m.erreur}`));
  const { salt, hash } = hashPassword(m.pw);
  await sql()`UPDATE comptes SET salt = ${salt}, hash = ${hash}, mdp_le = now() WHERE id = ${c.id}`;
  await revokeCompte(c.id);
  if (m.genere) await flash(`Nouveau mot de passe de ${c.login} : à transmettre à part, il ne sera plus affiché`, m.pw, c.slug, "comptes");
  revalidatePath("/admin/clients");
  redirect(retourComptes(c.slug, m.genere ? "" : "ok=compte_mdp"));
}

/** Droits changés : appliqués dès la page suivante, sans déconnexion (la session relit le compte). */
export async function droitsCompte(f: FormData) {
  const c = await compteDe(f);
  await sql()`UPDATE comptes SET droits = ${droitsValides(str(f, "droits"))} WHERE id = ${c.id}`;
  revalidatePath("/admin/clients");
  redirect(retourComptes(c.slug, "ok=compte_droits"));
}

export async function basculerCompte(f: FormData) {
  const c = await compteDe(f);
  await sql()`UPDATE comptes SET actif = NOT actif WHERE id = ${c.id}`;
  await revokeCompte(c.id);
  revalidatePath("/admin/clients");
  redirect(retourComptes(c.slug));
}

export async function supprimerCompte(f: FormData) {
  const c = await compteDe(f);
  await revokeCompte(c.id);
  await sql()`DELETE FROM comptes WHERE id = ${c.id}`;
  revalidatePath("/admin/clients");
  redirect(retourComptes(c.slug, "ok=compte_supprime"));
}

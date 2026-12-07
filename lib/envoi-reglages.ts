/**
 * Réglages d'envoi des mails par le serveur (SMTP), sans accès à la base : préréglages des fournisseurs,
 * lecture et contrôle d'un formulaire. Le mot de passe n'est jamais dans ces objets (il est chiffré à part).
 */

export type Securite = "ssl" | "starttls" | "aucune";
export type ModeEnvoi = "claude" | "serveur";

export type Fournisseur = {
  id: string;
  nom: string;
  hote: string;
  port: number;
  securite: Securite;
  limite_jour: number;
  aide: string;
  /** L'adresse d'expédition doit être celle de l'identifiant (Gmail, Microsoft) : sinon le fournisseur la remplace. */
  expediteur_impose?: boolean;
};

export const FOURNISSEURS: Fournisseur[] = [
  { id: "gmail", nom: "Gmail (mot de passe d'application)", hote: "smtp.gmail.com", port: 465, securite: "ssl", limite_jour: 400, expediteur_impose: true,
    aide: "Identifiant : l'adresse Gmail. Mot de passe : un mot de passe d'application (compte Google › Sécurité › Validation en deux étapes › Mots de passe des applications), pas le mot de passe du compte." },
  { id: "google_workspace", nom: "Google Workspace", hote: "smtp.gmail.com", port: 465, securite: "ssl", limite_jour: 1500, expediteur_impose: true,
    aide: "Identifiant : l'adresse du compte Workspace. Mot de passe : un mot de passe d'application." },
  { id: "brevo", nom: "Brevo", hote: "smtp-relay.brevo.com", port: 587, securite: "starttls", limite_jour: 300,
    aide: "Identifiant et clé : Brevo › SMTP et API › onglet SMTP. L'adresse d'expédition doit être sur un domaine authentifié dans Brevo." },
  { id: "mailjet", nom: "Mailjet", hote: "in-v3.mailjet.com", port: 587, securite: "starttls", limite_jour: 200,
    aide: "Identifiant : clé API. Mot de passe : clé secrète (Mailjet › Paramètres du compte › Clés API)." },
  { id: "ovh", nom: "Messagerie OVH", hote: "ssl0.ovh.net", port: 465, securite: "ssl", limite_jour: 200, expediteur_impose: true,
    aide: "Identifiant : l'adresse complète de la boîte OVH. Mot de passe : celui de la boîte." },
  { id: "microsoft365", nom: "Microsoft 365", hote: "smtp.office365.com", port: 587, securite: "starttls", limite_jour: 1000, expediteur_impose: true,
    aide: "Le SMTP authentifié doit être autorisé pour la boîte par l'administrateur Microsoft 365." },
  { id: "manuel", nom: "Autre (réglage manuel)", hote: "", port: 587, securite: "starttls", limite_jour: 200,
    aide: "Renseignez le serveur, le port et la sécurité donnés par votre fournisseur." },
];

export const fournisseur = (id: string | null | undefined): Fournisseur =>
  FOURNISSEURS.find((f) => f.id === id) ?? FOURNISSEURS[FOURNISSEURS.length - 1];

export type Reglages = {
  mode: ModeEnvoi;
  fournisseur: string;
  hote: string;
  port: number;
  securite: Securite;
  utilisateur: string;
  expediteur_nom: string;
  expediteur_adresse: string;
  reponse_a: string;
  limite_jour: number;
};

export const DEFAUT: Reglages = {
  mode: "claude", fournisseur: "gmail", hote: "smtp.gmail.com", port: 465, securite: "ssl",
  utilisateur: "", expediteur_nom: "", expediteur_adresse: "", reponse_a: "", limite_jour: 400,
};

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const estEmail = (s: string) => EMAIL.test(s.trim());

/** Contrôle les réglages ; renvoie la liste des problèmes (vide = utilisables pour envoyer). */
export function problemes(r: Reglages, motDePasseConnu: boolean): string[] {
  const p: string[] = [];
  if (!r.hote.trim() || !/^[a-z0-9.-]+$/i.test(r.hote.trim())) p.push("Serveur SMTP manquant ou invalide.");
  if (!Number.isInteger(r.port) || r.port < 1 || r.port > 65535) p.push("Port invalide.");
  if (r.port === 25) p.push("Le port 25 est bloqué par la plupart des hébergeurs : utilisez 465 (SSL) ou 587 (STARTTLS).");
  if (!r.utilisateur.trim()) p.push("Identifiant manquant.");
  if (!motDePasseConnu) p.push("Mot de passe manquant.");
  const exp = r.expediteur_adresse.trim() || r.utilisateur.trim();
  if (!estEmail(exp)) p.push("Adresse d'expédition invalide.");
  if (r.reponse_a.trim() && !estEmail(r.reponse_a)) p.push("Adresse de réponse invalide.");
  const f = fournisseur(r.fournisseur);
  if (f.expediteur_impose && estEmail(r.utilisateur) && estEmail(exp) && exp.toLowerCase() !== r.utilisateur.trim().toLowerCase())
    p.push(`${f.nom} n'accepte que l'adresse de l'identifiant comme expéditeur (${r.utilisateur.trim()}).`);
  if (!Number.isInteger(r.limite_jour) || r.limite_jour < 1) p.push("Limite par jour invalide.");
  return p;
}

/** Lit le formulaire de la console (valeurs texte), en partant des préréglages du fournisseur choisi pour les champs vides. */
export function depuisFormulaire(get: (k: string) => string): Reglages {
  const f = fournisseur(get("fournisseur"));
  const n = (k: string, d: number) => { const v = Number(get(k)); return get(k).trim() !== "" && Number.isFinite(v) ? Math.round(v) : d; };
  const sec = get("securite");
  return {
    mode: get("mode") === "serveur" ? "serveur" : "claude",
    fournisseur: f.id,
    hote: (get("hote").trim() || f.hote).toLowerCase(),
    port: n("port", f.port),
    securite: sec === "ssl" || sec === "starttls" || sec === "aucune" ? sec : f.securite,
    utilisateur: get("utilisateur").trim(),
    expediteur_nom: get("expediteur_nom").trim().slice(0, 120),
    expediteur_adresse: get("expediteur_adresse").trim(),
    reponse_a: get("reponse_a").trim(),
    limite_jour: n("limite_jour", f.limite_jour),
  };
}

/** En-tête « From » : nom affiché entre guillemets échappés, adresse d'expédition (ou l'identifiant). */
export function expediteur(r: Reglages, nomParDefaut: string): { name: string; address: string } {
  return { name: (r.expediteur_nom || nomParDefaut).replace(/[\r\n"]/g, " ").trim(), address: (r.expediteur_adresse || r.utilisateur).trim() };
}

/** Options de transport nodemailer (sans le mot de passe). */
export function transportOptions(r: Reglages) {
  return {
    host: r.hote,
    port: r.port,
    secure: r.securite === "ssl",
    requireTLS: r.securite === "starttls",
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  };
}

/** Message d'erreur SMTP compréhensible (les erreurs brutes ne contiennent jamais le mot de passe, mais elles sont techniques). */
export function erreurLisible(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  const code = (e as { code?: string; responseCode?: number })?.code;
  const rc = (e as { responseCode?: number })?.responseCode;
  if (code === "EAUTH" || rc === 535 || /535|auth/i.test(m)) return "Identifiant ou mot de passe refusé par le serveur SMTP (pour Gmail : utiliser un mot de passe d'application).";
  if (code === "ETIMEDOUT" || code === "ECONNECTION" || /timeout|ECONNREFUSED|ENOTFOUND/i.test(m)) return "Serveur SMTP injoignable (adresse, port ou sécurité à vérifier).";
  if (rc === 550 || rc === 553 || /recipient|mailbox/i.test(m)) return `Adresse refusée par le serveur : ${m.slice(0, 160)}`;
  if (/limit|quota|421|454/i.test(m)) return `Limite d'envoi du fournisseur atteinte : ${m.slice(0, 160)}`;
  return m.slice(0, 200);
}

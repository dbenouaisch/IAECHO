import nodemailer from "nodemailer";
import { sql } from "./db";
import { chiffrer, dechiffrer } from "./crypto";
import { refusPreparation } from "./preparation";
import { DEFAUT, erreurLisible, expediteur, problemes, transportOptions, type Reglages } from "./envoi-reglages";

/**
 * Envoi des mails par le serveur Echo (SMTP), à la place de Claude + Gmail : Claude ne recopie plus le HTML de chaque mail.
 * Réglé client par client dans la console (page « Envoi des mails ») ; « claude » (par défaut) garde l'envoi par Gmail.
 */

export type EtatEnvoi = { reglages: Reglages; motDePasse: boolean; maj: string | null; problemes: string[]; actif: boolean };

export async function lireEnvoi(tenantId: number): Promise<EtatEnvoi> {
  const r = (await sql()`SELECT reglages, mot_de_passe_enc IS NOT NULL AS mdp, maj FROM envoi_reglages WHERE tenant_id = ${tenantId}`) as
    { reglages: Partial<Reglages>; mdp: boolean; maj: string }[];
  const reglages: Reglages = { ...DEFAUT, ...(r[0]?.reglages ?? {}) };
  const motDePasse = !!r[0]?.mdp;
  const p = problemes(reglages, motDePasse);
  return { reglages, motDePasse, maj: r[0]?.maj ?? null, problemes: p, actif: reglages.mode === "serveur" && !p.length };
}

/** Enregistre les réglages. Mot de passe vide = garder l'actuel ; `oublier` l'efface. */
export async function enregistrerEnvoi(tenantId: number, reglages: Reglages, motDePasse: string, oublier = false) {
  const enc = motDePasse ? chiffrer(motDePasse) : null;
  await sql()`INSERT INTO envoi_reglages (tenant_id, reglages, mot_de_passe_enc, maj)
    VALUES (${tenantId}, ${JSON.stringify(reglages)}::jsonb, ${enc}, now())
    ON CONFLICT (tenant_id) DO UPDATE SET reglages = EXCLUDED.reglages, maj = now(),
      mot_de_passe_enc = CASE WHEN ${oublier} THEN NULL ELSE coalesce(EXCLUDED.mot_de_passe_enc, envoi_reglages.mot_de_passe_enc) END`;
}

async function transport(tenantId: number, r: Reglages) {
  const rows = (await sql()`SELECT mot_de_passe_enc FROM envoi_reglages WHERE tenant_id = ${tenantId}`) as { mot_de_passe_enc: string | null }[];
  const pass = rows[0]?.mot_de_passe_enc ? dechiffrer(rows[0].mot_de_passe_enc) : null;
  if (!pass) throw new Error("Mot de passe SMTP illisible : le saisir à nouveau dans la console (page Envoi des mails).");
  return nodemailer.createTransport({ ...transportOptions(r), auth: { user: r.utilisateur, pass } });
}

export async function envoyesAujourdhui(tenantId: number): Promise<number> {
  const r = (await sql()`SELECT count(*)::int AS n FROM envois WHERE tenant_id = ${tenantId} AND statut = 'envoye'
    AND created_at >= date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'`) as { n: number }[];
  return r[0]?.n ?? 0;
}

export type Mail = { a: string; objet: string; html: string; texte: string; mode: "test" | "reel" };
export type Resultat = { envoye: true; message_id: string | null } | { envoye: false; erreur: string };

/** Envoie un mail avec les réglages du client et l'inscrit au journal des envois. Ne lève jamais : renvoie l'erreur. */
export async function envoyerMail(tenantId: number, nomClient: string, m: Mail, etat?: EtatEnvoi): Promise<Resultat> {
  const e = etat ?? (await lireEnvoi(tenantId));
  const noter = async (statut: "envoye" | "echec", messageId: string | null, erreur: string | null) => {
    await sql()`INSERT INTO envois (tenant_id, a, objet, mode, statut, message_id, erreur)
      VALUES (${tenantId}, ${m.a}, ${m.objet.slice(0, 300)}, ${m.mode}, ${statut}, ${messageId}, ${erreur})`.catch((x) => console.error("envois", x));
  };
  const refus = refusPreparation(m.a);
  if (refus) return { envoye: false, erreur: refus };
  if (e.problemes.length) return { envoye: false, erreur: `Réglages d'envoi incomplets : ${e.problemes.join(" ")}` };
  if ((await envoyesAujourdhui(tenantId)) >= e.reglages.limite_jour) {
    const erreur = `Limite de ${e.reglages.limite_jour} envois par jour atteinte.`;
    await noter("echec", null, erreur);
    return { envoye: false, erreur };
  }
  try {
    const t = await transport(tenantId, e.reglages);
    const info = await t.sendMail({
      from: expediteur(e.reglages, `Echo – ${nomClient}`),
      to: m.a,
      ...(e.reglages.reponse_a ? { replyTo: e.reglages.reponse_a } : {}),
      subject: m.objet,
      html: m.html,
      text: m.texte,
      headers: { "X-Echo-Client": nomClient.replace(/[^\w .-]/g, "") },
    });
    const id = (info.messageId as string | undefined) ?? null;
    await noter("envoye", id, null);
    return { envoye: true, message_id: id };
  } catch (x) {
    const erreur = erreurLisible(x);
    await noter("echec", null, erreur);
    return { envoye: false, erreur };
  }
}

/** Vérifie la connexion SMTP (sans envoyer). */
export async function verifierConnexion(tenantId: number): Promise<{ ok: boolean; message: string }> {
  const e = await lireEnvoi(tenantId);
  if (e.problemes.length) return { ok: false, message: e.problemes.join(" ") };
  try {
    await (await transport(tenantId, e.reglages)).verify();
    return { ok: true, message: `Connexion acceptée par ${e.reglages.hote}.` };
  } catch (x) {
    return { ok: false, message: erreurLisible(x) };
  }
}

export async function derniersEnvois(tenantId: number, n = 30) {
  return (await sql()`SELECT id, a, objet, mode, statut, message_id, erreur, created_at FROM envois
    WHERE tenant_id = ${tenantId} ORDER BY created_at DESC LIMIT ${n}`) as
    { id: number; a: string; objet: string | null; mode: string; statut: string; message_id: string | null; erreur: string | null; created_at: string }[];
}

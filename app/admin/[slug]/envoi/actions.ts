"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantAccess } from "@/lib/auth";
import { tenantBySlug } from "@/lib/config";
import { ensureSchema } from "@/lib/db";
import { enregistrerEnvoi, envoyerMail, lireEnvoi, verifierConnexion } from "@/lib/envoi";
import { depuisFormulaire, estEmail } from "@/lib/envoi-reglages";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

async function client(f: FormData) {
  const slug = str(f, "slug").trim();
  await requireTenantAccess(slug);
  await ensureSchema();
  const t = await tenantBySlug(slug);
  if (!t) throw new Error("Client inconnu");
  return t;
}

const retour = (slug: string, ok: boolean, msg: string) =>
  redirect(`/admin/${slug}/envoi?${ok ? "ok" : "ko"}=${encodeURIComponent(msg.slice(0, 300))}`);

export async function saveEnvoi(f: FormData) {
  const t = await client(f);
  const r = depuisFormulaire((k) => str(f, k));
  const avant = await lireEnvoi(t.id);
  const mdp = str(f, "mot_de_passe").replace(/\s+/g, ""); // les mots de passe d'application Google s'affichent par groupes de 4
  // Changer de serveur ou d'identifiant sans nouveau mot de passe garderait un mot de passe d'un autre compte : on l'efface.
  const autreCompte = avant.motDePasse && !mdp && (avant.reglages.hote !== r.hote || avant.reglages.utilisateur.toLowerCase() !== r.utilisateur.toLowerCase());
  await enregistrerEnvoi(t.id, r, mdp, f.get("oublier") === "on" || autreCompte);
  revalidatePath(`/admin/${t.slug}/envoi`);
  const apres = await lireEnvoi(t.id);
  if (r.mode === "serveur" && apres.problemes.length) retour(t.slug, false, `Enregistré, mais l'envoi par le serveur reste inactif : ${apres.problemes.join(" ")}`);
  retour(t.slug, true, r.mode === "serveur" ? "Enregistré : les prochaines éditions partiront par le serveur." : "Enregistré : les éditions restent envoyées par Claude avec Gmail.");
}

export async function testerConnexion(f: FormData) {
  const t = await client(f);
  const r = await verifierConnexion(t.id);
  retour(t.slug, r.ok, r.message);
}

export async function envoyerTest(f: FormData) {
  const t = await client(f);
  const a = str(f, "a").trim();
  if (!estEmail(a)) retour(t.slug, false, "Adresse du mail de test invalide.");
  const etat = await lireEnvoi(t.id);
  const quand = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#3B495B"><p><strong>Mail de test Echo</strong></p><p>Si vous lisez ce message, le serveur Echo peut envoyer les éditions de ${t.nom} avec les réglages enregistrés (${etat.reglages.hote}, port ${etat.reglages.port}).</p><p style="color:#7A8199;font-size:13px">Envoyé le ${quand}.</p></div>`;
  const r = await envoyerMail(t.id, t.nom, { a, objet: `[Test] Envoi des mails Echo – ${t.nom}`, html, texte: `Mail de test Echo : le serveur peut envoyer les éditions de ${t.nom}. Envoyé le ${quand}.`, mode: "test" }, etat);
  retour(t.slug, r.envoye, r.envoye ? `Mail de test envoyé à ${a}. Vérifiez qu'il est arrivé en boîte de réception (et pas en indésirables).` : r.erreur);
}

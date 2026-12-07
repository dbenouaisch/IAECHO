import { enPreparation } from "./preparation";
import { dechiffrer } from "./crypto";
import { sql } from "./db";

/** Adresse de déclenchement d'une tâche planifiée Claude (API « routines fire »). */
export const URL_ROUTINE = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_-]{6,80}\/fire$/;
export const DELAI_MIN_MINUTES = 10;

export type ResultatEnvoi = { ok: true; session_url?: string } | { ok: false; erreur: string };

/** Déclenche immédiatement la tâche Echo du client. Un seul envoi manuel toutes les 10 minutes. */
export async function envoyerMaintenant(tenantId: number, par: string, emails?: string[], fiches?: Record<string, unknown>[]): Promise<ResultatEnvoi> {
  const rows = (await sql()`SELECT routine_url, routine_token_enc, envoi_manuel_le FROM tenants WHERE id = ${tenantId}`) as { routine_url: string | null; routine_token_enc: string | null; envoi_manuel_le: string | null }[];
  const r = rows[0];
  if (enPreparation()) return { ok: false, erreur: "Mode préparation : « Envoyer maintenant » est désactivé sur ce serveur jusqu'à la bascule (il déclencherait l'édition réelle de l'ancien serveur)." };
  if (!r?.routine_url || !r.routine_token_enc) return { ok: false, erreur: "L'envoi immédiat n'est pas configuré pour ce client." };
  if (r.envoi_manuel_le && Date.now() - new Date(r.envoi_manuel_le).getTime() < DELAI_MIN_MINUTES * 60e3)
    return { ok: false, erreur: `Un envoi a déjà été demandé il y a moins de ${DELAI_MIN_MINUTES} minutes.` };
  const token = dechiffrer(r.routine_token_enc);
  if (!token) return { ok: false, erreur: "La clé de déclenchement est illisible (mot de passe administrateur changé ?) : saisissez-la à nouveau." };
  if (!URL_ROUTINE.test(r.routine_url)) return { ok: false, erreur: "Adresse de déclenchement invalide." };

  // On réserve le créneau avant l'appel pour éviter deux envois sur un double clic.
  const pris = (await sql()`UPDATE tenants SET envoi_manuel_le = now() WHERE id = ${tenantId}
    AND (envoi_manuel_le IS NULL OR envoi_manuel_le < now() - make_interval(mins => ${DELAI_MIN_MINUTES})) RETURNING id`) as unknown[];
  if (!pris.length) return { ok: false, erreur: "Un envoi vient déjà d'être demandé." };
  // Sélection : le serveur ne montrera à Claude que ces destinataires jusqu'à la fin de l'exécution (ou 45 minutes).
  await sql()`UPDATE tenants SET envoi_cible = ${emails?.length ? JSON.stringify(fiches?.length ? fiches : emails.map((e) => ({ email: e.toLowerCase() }))) : null}::jsonb WHERE id = ${tenantId}`;
  const cible = emails?.length ? ` Destinataires sélectionnés dans la console (et seulement eux) : ${emails.join(", ")}.` : "";

  try {
    const res = await fetch(r.routine_url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ text: `Envoi immédiat demandé depuis la console Echo par ${par}.${cible} Produire et envoyer l'édition du jour comme prévu par la tâche (mode réel), aux destinataires que renvoie echo_lire_configuration. Un destinataire qui n'a encore rien reçu aujourd'hui reçoit l'édition du jour reprise avec echo_reprendre_edition (sans nouvelle collecte). Si un destinataire a déjà reçu l'édition du jour, ne lui envoyer que les articles nouveaux depuis, ou rien.` }),
      signal: AbortSignal.timeout(20000),
    });
    const corps = (await res.json().catch(() => ({}))) as { claude_code_session_url?: string; error?: { message?: string } };
    if (!res.ok) {
      await sql()`UPDATE tenants SET envoi_manuel_le = NULL, envoi_cible = NULL WHERE id = ${tenantId}`;
      const msg = res.status === 401 || res.status === 403 ? "clé refusée (régénérez-la dans la tâche Claude)" : res.status === 404 ? "tâche introuvable (adresse incorrecte)" : res.status === 429 ? "limite quotidienne d'exécutions atteinte" : `erreur ${res.status}`;
      return { ok: false, erreur: `Claude a refusé le déclenchement : ${msg}.${corps.error?.message ? " " + corps.error.message.slice(0, 200) : ""}` };
    }
    return { ok: true, session_url: corps.claude_code_session_url };
  } catch (e) {
    await sql()`UPDATE tenants SET envoi_manuel_le = NULL, envoi_cible = NULL WHERE id = ${tenantId}`;
    return { ok: false, erreur: `Claude ne répond pas (${(e as Error).name === "TimeoutError" ? "délai dépassé" : "erreur réseau"}). Réessayez.` };
  }
}

export type Fiche = { email: string; nom?: string; themes?: unknown; format?: string; role?: string; actif?: boolean; id?: string };

/** Destinataires choisis pour un envoi immédiat en cours (null = tous). Valable 45 minutes après la demande. */
export async function fichesEnCours(tenantId: number): Promise<Fiche[] | null> {
  const r = (await sql()`SELECT envoi_cible FROM tenants WHERE id = ${tenantId}
    AND envoi_cible IS NOT NULL AND envoi_manuel_le > now() - interval '45 minutes'`) as { envoi_cible: (Fiche | string)[] }[];
  const c = r[0]?.envoi_cible;
  return c ? c.map((x) => (typeof x === "string" ? { email: x } : { ...x, email: String(x.email).toLowerCase() })) : null;
}
export async function cibleEnCours(tenantId: number): Promise<string[] | null> {
  const f = await fichesEnCours(tenantId);
  return f ? f.map((x) => x.email) : null;
}
export async function effacerCible(tenantId: number) {
  await sql()`UPDATE tenants SET envoi_cible = NULL WHERE id = ${tenantId} AND envoi_cible IS NOT NULL`;
}

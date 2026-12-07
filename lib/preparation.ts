/**
 * Mode préparation : Echo tourne sur un nouveau serveur (VPS) en parallèle de l'ancien, avant la bascule.
 * Activé par ECHO_PREPARATION_ADRESSES (adresses séparées par des virgules) : tout envoi, test ou réel, est limité à ces adresses,
 * et le bouton « Envoyer maintenant » est bloqué (il déclencherait la vraie tâche planifiée, reliée à l'ancien serveur).
 */
export function adressesPreparation(): string[] {
  return (process.env.ECHO_PREPARATION_ADRESSES || "").split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.includes("@"));
}

export const enPreparation = () => adressesPreparation().length > 0;

/** null = envoi permis ; sinon le motif du refus. */
export function refusPreparation(email: string): string | null {
  const ok = adressesPreparation();
  if (!ok.length) return null;
  return ok.includes(email.trim().toLowerCase())
    ? null
    : `Mode préparation : ce serveur n'envoie qu'à ${ok.join(", ")} tant que la bascule n'est pas faite. Rien n'a été envoyé à ${email}.`;
}

export const MESSAGE_PREPARATION =
  "Copie de préparation : les éditions réelles partent encore de l'ancien serveur. Ici, les envois sont limités aux adresses d'essai et « Envoyer maintenant » est désactivé.";

import { createMcpHandler } from "mcp-handler";
import { bearer, tenantFromToken } from "@/lib/tenants";
import { registerTools } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(req: Request): Promise<Response> {
  let tenant;
  try {
    tenant = await tenantFromToken(bearer(req));
  } catch (e) {
    return Response.json({ erreur: (e as Error).message }, { status: 503 });
  }
  if (!tenant) {
    return Response.json(
      { erreur: "Jeton absent ou invalide. Ajoutez l'en-tête Authorization: Bearer <jeton du client> au connecteur." },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="echo"' } },
    );
  }
  const handler = createMcpHandler((server) => registerTools(server, tenant), {
    serverInfo: { name: `echo-${tenant.slug}`, version: "0.1.0" },
    instructions:
      `Serveur de données de l'agent de veille Echo pour ${tenant.nom}. ` +
      "Au début d'une édition : echo_lire_configuration puis echo_lire_historique. " +
      "Collecte : lire les flux RSS avec echo_lire_flux (pas WebFetch) ; dater ou résumer un résultat de recherche web avec echo_lire_pages. " +
      "Mise en page : un appel à echo_composer_mail par destinataire, puis envoyer objet, html et texte tels quels avec Gmail. " +
      "Après l'envoi : echo_archiver_envoi (mode réel uniquement) puis echo_journaliser_execution, même en cas d'échec.",
  });
  return handler(req);
}

export { handle as GET, handle as POST, handle as DELETE };

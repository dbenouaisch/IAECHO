#!/bin/bash
# Installe Echo sur le VPS partagé, branché sur le Caddy et le PostgreSQL du socle (~/plateforme).
# Crée ~/IAECHO/.env tout seul ; seul le mot de passe de la console est demandé (saisie cachée). Rejouable : un .env existant est gardé.
# Préalable : la base echo existe dans le socle (~/plateforme/ajouter-base-echo.sh) et le Caddyfile contient le bloc /echo.
# Usage :  git clone https://github.com/dbenouaisch/IAECHO.git ~/IAECHO && ~/IAECHO/deploy/installer-vps.sh
# Mises à jour ensuite :  ~/plateforme/mettre-a-jour.sh IAECHO
set -euo pipefail
SOCLE="$HOME/plateforme"
[ -f "$SOCLE/.env" ] || { echo "Socle introuvable : $SOCLE/.env manque."; exit 1; }
set -a; . "$SOCLE/.env"; set +a
for v in DOMAINE ECHO_DB_PASSWORD; do
  [ -n "${!v:-}" ] || { echo "Variable $v absente du socle. Lance d'abord : ~/plateforme/ajouter-base-echo.sh"; exit 1; }
done

[ -d "$HOME/IAECHO" ] || git clone https://github.com/dbenouaisch/IAECHO.git "$HOME/IAECHO"
cd "$HOME/IAECHO"

if [ ! -f .env ]; then
  echo "Mot de passe super-administrateur de la console Echo."
  echo "Reprends celui de Vercel (variable ECHO_ADMIN_PASSWORD) pour garder lisibles les secrets repris de Neon."
  read -rsp "Colle-le puis Entrée (rien = en créer un nouveau) : " MDP; echo
  NOUVEAU=
  if [ -z "$MDP" ]; then MDP=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20); NOUVEAU=1; fi
  [ ${#MDP} -ge 12 ] || { echo "Mot de passe trop court : 12 caractères au moins (la console reste fermée en dessous)."; exit 1; }
  echo
  echo "Essai en parallèle de Vercel (mode préparation) : ce serveur n'enverra qu'aux adresses indiquées, et « Envoyer maintenant » y sera bloqué."
  read -rp "Adresses d'essai, séparées par des virgules (rien = mise en service directe) : " ESSAI
  umask 077
  cat > .env <<ENV
DOMAINE=$DOMAINE
ECHO_DB_PASSWORD=$ECHO_DB_PASSWORD
ECHO_ADMIN_PASSWORD=$MDP
ECHO_CLE_SECRETS=
ECHO_PREPARATION_ADRESSES=$ESSAI
ENV
  echo "Fichier ~/IAECHO/.env créé."
  [ -n "$NOUVEAU" ] && echo "Nouveau mot de passe de la console (à noter maintenant, il ne sera plus affiché) : $MDP"
fi

PG() { docker compose -f "$SOCLE/docker-compose.yml" --project-directory "$SOCLE" exec -T postgres "$@"; }
N=$(PG psql -U postgres -d echo -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
if [ "$N" = "0" ]; then
  echo
  echo "La base echo est vide. Reprendre les données d'Echo depuis Neon (Vercel) : clients, configuration, historique, dossiers ?"
  read -rp "Reprendre depuis Neon ? (o/n) " REP
  if [ "$REP" = "o" ] || [ "$REP" = "O" ]; then "$HOME/IAECHO/deploy/reprendre-neon.sh"; else echo "Départ à neuf : Echo créera ses tables et le client Ideal Audition au premier appel."; fi
fi

echo "== Construction et démarrage d'Echo (3 à 6 minutes) =="
docker compose up -d --build

OK=
for i in $(seq 1 36); do
  if curl -fsS "https://$DOMAINE/echo/api/health" >/dev/null 2>&1; then OK=1; break; fi
  sleep 5
done
[ -n "$OK" ] || { echo "Echo ne répond pas. Regarde :  cd ~/IAECHO && docker compose logs app"; exit 1; }

echo
echo "Echo est en ligne : https://$DOMAINE/echo/admin"
if grep -q '^ECHO_PREPARATION_ADRESSES=.\+' .env; then
  echo "MODE PRÉPARATION : envois limités à $(grep '^ECHO_PREPARATION_ADRESSES=' .env | cut -d= -f2-). Bascule : docs/DEPLOIEMENT-VPS.md, section « Fin de l'essai »."
fi
echo "Connecteur Claude (MCP) : https://$DOMAINE/echo/api/mcp   (même jeton que sur Vercel si les données ont été reprises)"
echo "État : https://$DOMAINE/echo/api/health"

#!/bin/bash
# Reprend toutes les données d'Echo depuis Neon (Vercel) dans la base echo du socle, AVANT le premier démarrage d'Echo sur le VPS.
# Usage, sur le VPS :  ~/IAECHO/deploy/reprendre-neon.sh        (appelé aussi par installer-vps.sh)
#                      ~/IAECHO/deploy/reprendre-neon.sh --refaire   (fin d'un essai : efface la base echo du VPS, après confirmation et copie de sécurité)
# L'adresse Neon est demandée en saisie cachée (ou lue dans NEON_URL) : celle de la variable DATABASE_URL du projet Vercel.
# Sans --refaire, refuse de travailler si la base echo contient déjà des tables (rien n'est écrasé).
set -euo pipefail
SOCLE="$HOME/plateforme"
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "~/IAECHO/.env introuvable : lancer d'abord deploy/installer-vps.sh."; exit 1; }
set -a; . ./.env; set +a
PG() { docker compose -f "$SOCLE/docker-compose.yml" --project-directory "$SOCLE" exec -T postgres "$@"; }

N=$(PG psql -U postgres -d echo -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
[ "$N" = "0" ] || [ "${1:-}" = "--refaire" ] || { echo "La base echo contient déjà $N table(s) : reprise annulée pour ne rien écraser (fin d'essai : ajouter --refaire)."; exit 1; }

if [ -z "${NEON_URL:-}" ]; then
  echo "Adresse de la base Neon : Vercel › projet echo-agent › Settings › Environment Variables › DATABASE_URL (Production)."
  read -rsp "Colle l'adresse puis Entrée : " NEON_URL; echo
fi
[[ "$NEON_URL" == postgres* ]] || { echo "Adresse non reconnue (elle commence par postgres:// ou postgresql://)."; exit 1; }
# pg_dump passe par la connexion directe de Neon, pas par le regroupeur de connexions (-pooler).
DIRECTE="${NEON_URL/-pooler./.}"

echo "== Version de la base Neon =="
VER=$(docker run --rm postgres:17-alpine psql "$DIRECTE" -tAc "SHOW server_version_num")
MAJ=$(( VER / 10000 ))
echo "PostgreSQL $MAJ"


echo "== Copie des données (1 à 3 minutes) =="
FICHIER=$(mktemp /tmp/echo-neon-XXXXXX.sql)
trap 'rm -f "$FICHIER"' EXIT
docker run --rm postgres:"$MAJ"-alpine pg_dump "$DIRECTE" --no-owner --no-acl --format=plain > "$FICHIER"
# Réglage propre à PostgreSQL 17, inconnu du PostgreSQL 16 du socle.
sed -i '/^SET transaction_timeout/d' "$FICHIER"
# Fin d'essai : on n'efface la base du VPS qu'une fois la copie de Neon réussie.
if [ "${1:-}" = "--refaire" ]; then
  # Fin d'un essai en parallèle : la base du VPS est remplacée par les données actuelles de Neon.
  echo "ATTENTION : tout le contenu de la base echo du VPS ($N tables) va être effacé puis remplacé par les données actuelles de Neon."
  echo "Ce qui a été fait sur le VPS pendant l'essai (éditions d'essai, réglages, avis) sera perdu. Une copie de sécurité est faite avant."
  read -rp "Tape REFAIRE pour confirmer : " OK
  [ "$OK" = "REFAIRE" ] || { echo "Annulé, rien n'a changé."; exit 1; }
  mkdir -p "$SOCLE/sauvegardes"
  COPIE="$SOCLE/sauvegardes/echo-avant-refaire-$(date +%F_%H%M).dump"
  PG pg_dump -U postgres -Fc echo > "$COPIE" && echo "Copie de sécurité : $COPIE"
  docker compose stop app >/dev/null 2>&1 || true
  PG psql -v ON_ERROR_STOP=1 -U postgres -c "DROP DATABASE echo WITH (FORCE)" -c "CREATE DATABASE echo OWNER echo" -c "REVOKE CONNECT ON DATABASE echo FROM PUBLIC" >/dev/null
  N=0
  REDEMARRER=1
fi
PG psql -q -v ON_ERROR_STOP=1 -U echo -d echo < "$FICHIER" > /dev/null

echo "== Contrôle =="
PG psql -U echo -d echo -tAc "SELECT 'clients : ' || count(*) FROM tenants UNION ALL SELECT 'articles envoyés : ' || count(*) FROM historique UNION ALL SELECT 'éditions : ' || count(*) FROM executions"

# Clé de chiffrement de l'ancien serveur : garde lisibles le jeton « Envoyer maintenant » et les autres secrets chiffrés.
if ! grep -q '^ECHO_CLE_SECRETS=.\+' .env; then
  CLE=$(printf 'echo-enc:%s:%s' "$ECHO_ADMIN_PASSWORD" "$NEON_URL" | sha256sum | cut -d' ' -f1)
  sed -i '/^ECHO_CLE_SECRETS=/d' .env
  echo "ECHO_CLE_SECRETS=$CLE" >> .env
  echo "Clé de chiffrement reprise (valable si ECHO_ADMIN_PASSWORD est le même que sur Vercel)."
fi
echo "Données reprises de Neon."
if [ -n "${REDEMARRER:-}" ]; then docker compose up -d app && echo "Echo redémarré sur les données reprises."; fi

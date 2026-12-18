# CLAUDE.md — IAECHO, serveur de l'agent de veille Echo

Consignes pour Claude Code, propres à ce projet. À lire avant toute modification.
Les consignes communes aux projets Idéal Audition sont dans `.claude/rules/IA-commun.md` (copie de `~/Code/IAPLATEFORME/consignes/IA-commun.md`).

## Le produit
Echo est un agent de veille d'entreprise. Ce dépôt est son **serveur** : connecteur Claude (MCP), console d'administration
et données (configuration de chaque client, historique des envois, compte rendu de chaque exécution, retours des lecteurs).
La veille elle-même (collecte, analyse, rédaction, envoi) est faite par Claude : une tâche planifiée et la compétence `echo-veille`.
Un seul serveur sert plusieurs clients (`tenants`) ; Idéal Audition est le premier.

## Pile technique (écarts avec IAMDM)
- Next.js 16 (App Router), React 19, TypeScript. **Pas de dossier `src/`** : `app/`, `lib/`, `tests/` à la racine.
- **Pas de Drizzle ni de migrations** : SQL direct (`pg`, ou Neon sur Vercel) ; tables et vues créées au premier appel dans `lib/db.ts`.
- **Pas de Tailwind** : styles dans `app/globals.css`.
- Tests avec `node --test` (pas Vitest), sur les fichiers de règles pures.
- Deux hébergements possibles : VPS partagé sous `/echo` (`NEXT_PUBLIC_BASE_PATH`, `BASE` de `lib/chemin.ts`) ou Vercel à la racine.
- Serveur MCP : `mcp-handler` et `@modelcontextprotocol/server`, route `app/api/mcp`.

## Commandes
```bash
npm install
npm run dev          # next dev
npm test             # règles pures (tests/*.test.mjs)
npm run typecheck    # tsc --noEmit
npm run build
```

## Architecture
```
app/api/mcp            Le connecteur Claude ; les outils sont dans lib/tools.ts
app/api/auth           Entrée par la porte d'IAMDM (connexion, retour)
app/api/health         Sonde de santé (et ?flux=1 : flux lisibles depuis le serveur)
app/admin              Console : Pilotage, Veille, Configuration ; app/admin/[slug] = un client ; app/admin/clients = tous les clients
app/a · app/l          Liens courts des mails (avis « Utile / Hors sujet », liens)
app/secours            Page de secours
lib/*-regles.ts, planning.ts, porte-iamdm.ts, references.ts   Règles PURES, testées dans tests/
lib/db.ts              Connexion, création des tables et des vues (dont `intranet_nouvelles`)
lib/tools.ts           Outils MCP exposés à Claude (`echo_…`)
lib/config.ts · consignes.ts · themes.ts   Configuration d'un client : brouillon, version publiée, archives
lib/envoi.ts · mail.ts Envoi et mise en page des mails
lib/porte-iamdm.ts · iamdm.ts · auth.ts    Connexion par IAMDM et session
seed/                  Données de départ d'Idéal Audition
skills/echo-veille     La compétence Claude qui produit une édition
```

## Règles non négociables
1. **Le serveur n'appelle jamais Claude** et ne contient aucune clé API Claude.
2. **Brouillon puis publication** : toute modification de configuration va dans un brouillon ; les éditions n'utilisent que la version publiée.
3. **Cloisonnement par client** : un jeton de connecteur ne lit et n'écrit que son espace.
4. Les secrets (jetons, mots de passe) ne sont affichés qu'une fois et gardés en empreinte.
5. `echo_archiver_envoi` n'archive rien en mode test ; `echo_journaliser_execution` est appelé même en cas d'échec.
6. **Mode préparation** (`ECHO_PREPARATION_ADRESSES`) : aucun envoi vers une adresse hors de la liste.
7. Sous `/echo` : `fetch`, `<a>` brut et `src` ne sont pas préfixés par Next ; passer par `lib/chemin.ts`.
8. Changer un outil MCP (nom, paramètres) = mettre à jour `skills/echo-veille/SKILL.md` et le `README.md`.

## Connexion, droits, intégrations
- Entrée par la **porte d'IAMDM** quand `IAMDM_ENTREE_SECRET` est renseigné (application `echo`, même protocole qu'AFNOR : code + PKCE,
  revérification au plus une fois par minute, tolérance de 15 minutes). Règles dans `lib/porte-iamdm.ts`.
- Rôles déclarés dans IAMDM : `administrateur` (tout, tous les clients) et `utilisateur` (consultation seule du client relié,
  `IAMDM_CLIENT`). Echo y est « ne dépend pas des centres » : même rôle pour le Siège et les centres. Rôle inconnu = aucun droit.
- Secours : mot de passe super-administrateur `ECHO_ADMIN_PASSWORD`.
- Vue `intranet_nouvelles` : ce que l'intranet d'IAMDM peut lire (articles envoyés, sans destinataires), par la base.
- Connecteur Claude : `https://DOMAINE/echo/api/mcp`, jeton Bearer propre à chaque client.

## Déploiement
- VPS : un seul conteneur, `echo-app`, base `echo` du socle. Installation : `deploy/installer-vps.sh`.
  Mise à jour : `~/plateforme/mettre-a-jour.sh IAECHO`. Sonde : `/echo/api/health`.
- Reprise des données de l'ancien serveur (Neon) : `deploy/reprendre-neon.sh`.

## Documents à lire
- `README.md` : outils MCP, console, rôles, planning par destinataire.
- `docs/DEPLOIEMENT-VPS.md` : installation, essai en parallèle, bascule.
- `docs/INSTALLATION-CLIENT.md`, `docs/MISE-EN-ROUTE-ADMIN.md`, `docs/REMISE-EN-ROUTE.md`.
- `skills/echo-veille/SKILL.md` : ce que Claude fait à chaque édition.

# Echo · serveur de l'agent de veille

Serveur MCP hébergé sur Vercel. Il sert de **connecteur Claude** à l'agent de veille Echo et garde ses données : configuration de chaque client, historique des envois, compte rendu de chaque exécution.

La logique de veille (collecte, analyse, rédaction, envoi) est dans Claude : une tâche planifiée et la compétence `echo-veille`. Ce serveur n'appelle jamais Claude et ne contient aucune clé API Claude.

## Architecture

```
Compte Claude du client                     Vercel (ce dépôt)
┌──────────────────────────┐   MCP + jeton   ┌──────────────────────────┐
│ Tâche planifiée          │ ──────────────▶ │ /api/mcp  (5 outils)     │
│ Compétence echo-veille   │ ◀────────────── │ Postgres (Neon)          │
│ Connecteur Gmail/Outlook │                 │ / et /api/health (état)  │
└──────────────────────────┘                 └──────────────────────────┘
```

Un seul déploiement sert tous les clients. Chaque client a son espace (`tenants`) et son propre jeton.

## Outils exposés à Claude (7)

| Outil | Rôle |
|---|---|
| `echo_lire_configuration` | Configuration publiée du client (entreprise, identité, planning, collecte, analyse, thèmes, destinataires, consignes) |
| `echo_lire_historique` | Articles déjà envoyés sur N jours, pour éviter les doublons |
| `echo_archiver_envoi` | Archive une édition réelle (rien en mode test) |
| `echo_journaliser_execution` | Compte rendu de l'exécution, même en cas d'échec |
| `echo_lire_executions` | Derniers comptes rendus d'exécution (diagnostic, qualité) |
| `echo_importer_configuration` | Nouvelle version de la configuration, en brouillon ou publiée |
| `echo_importer_historique` | Reprise d'articles déjà envoyés par un ancien système, avec leur date |

## Mise en service (première fois)

1. **Vercel › Add New › Project** : importer le dépôt `echo-agent`. Aucun réglage à changer.
2. **Onglet Storage** du projet : ajouter une base **Postgres (Neon)**, région Europe. Vercel crée `DATABASE_URL`.
3. **Settings › Environment Variables** : ajouter `ECHO_TOKEN_IDEAL_AUDITION` avec un jeton aléatoire de 40 caractères (lettres et chiffres, par exemple depuis un générateur de mots de passe). Puis **Redeploy**.
4. Ouvrir l'adresse du projet : la page d'accueil doit afficher « Base de données : connectée » et « Jeton : configuré ». Les tables et la configuration de départ d'Ideal Audition se créent au premier appel.
5. **Claude › Paramètres › Connecteurs › Ajouter un connecteur personnalisé** :
   - Nom : `Echo`
   - URL : `https://<adresse-du-projet>.vercel.app/api/mcp`
   - En-tête de requête : `Authorization` = `Bearer <le jeton de l'étape 3>`

## Console d'administration

Adresse : `/admin` (connexion sur `/login`). Activée par la variable `ECHO_ADMIN_PASSWORD` (12 caractères minimum).

Écrans : tableau de bord (exécutions, versions), réglages et identité, thèmes et sources, destinataires, consignes à Claude, historique, journal des exécutions. Toute modification va dans un **brouillon** ; les éditions n'utilisent que la version **publiée**. Une version archivée peut être restaurée dans un brouillon.

## Ajouter un client

1. Insérer une ligne dans `tenants` (slug, nom) et sa configuration (outil `echo_importer_configuration`, ou fichier dans `seed/`).
2. Ajouter la variable `ECHO_TOKEN_<SLUG>` (slug en majuscules, tirets remplacés par `_`) et redéployer.
3. Dans le compte Claude du client : ajouter le connecteur avec ce jeton.

## Développement

```
npm install
npm run typecheck
npm run build
```

Le plan Vercel Hobby convient pour le développement et les tests. Il est réservé à un usage personnel et non commercial : passer au plan Pro avant de servir des clients.

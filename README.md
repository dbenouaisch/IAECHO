# Echo · serveur de l'agent de veille

Serveur MCP hébergé sur Vercel. Il sert de **connecteur Claude** à l'agent de veille Echo et garde ses données : configuration de chaque client, historique des envois, compte rendu de chaque exécution.

> **VPS OVH (dépôt IAECHO)** : Echo peut aussi tourner sur le VPS partagé d'Ideal Audition, sous `https://DOMAINE/echo`, avec le Caddy et le PostgreSQL du socle IAPLATEFORME. Voir [docs/DEPLOIEMENT-VPS.md](docs/DEPLOIEMENT-VPS.md).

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

## Outils exposés à Claude (9)

| Outil | Rôle |
|---|---|
| `echo_lire_configuration` | Configuration publiée du client (entreprise, identité, planning, collecte, analyse, thèmes, destinataires, consignes) |
| `echo_lire_historique` | Articles déjà envoyés sur N jours, pour éviter les doublons |
| `echo_archiver_envoi` | Archive une édition réelle (rien en mode test) |
| `echo_journaliser_execution` | Compte rendu de l'exécution, même en cas d'échec |
| `echo_liens_avis` | Liens courts « Utile / Hors sujet » pour les articles d'un mail |
| `echo_lire_avis` | Retours des lecteurs (par thème et derniers avis) |
| `echo_lire_executions` | Derniers comptes rendus d'exécution (diagnostic, qualité) |
| `echo_importer_configuration` | Nouvelle version de la configuration, en brouillon ou publiée |
| `echo_modifier_theme` | Modifie une recherche dans le brouillon : mots-clés ajoutés ou retirés, lien au dossier d'entreprise (`auto`), publication possible |
| `echo_modifier_consigne` | Remplace des passages exacts d'une consigne (par exemple une liste recopiée par `{concurrents}`), brouillon ou publication |
| `echo_modifier_reglages` | Réglages de collecte (nombre de recherches web…) et pages surveillées ajoutées, en un appel, brouillon ou publication |
| `echo_importer_historique` | Reprise d'articles déjà envoyés par un ancien système, avec leur date |
| `echo_surveiller_sources` | Sources primaires lues sans IA : établissements des concurrents créés ou fermés récemment (registre SIRENE, API publique recherche-entreprises, sans clé) et nouveaux liens des pages surveillées du dossier d'entreprise |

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

Menu en trois groupes : **Pilotage** (tableau de bord avec tendances et apprentissage, éditions et retours des lecteurs, dossiers suivis), **Veille** (thèmes et recherches, sources et organismes) et **Configuration**, repliée par défaut (dossier d'entreprise, consignes à Claude, planning et réglages, appareils connectés, destinataires, identité du mail). Le guide « Comment utiliser Echo » (`/admin/<client>/guide`) présente ce menu selon le rôle : dirigeant lecteur, responsable de veille, administrateur. Toute modification va dans un **brouillon** ; les éditions n'utilisent que la version **publiée**. Une version archivée peut être restaurée dans un brouillon.

## Retours des lecteurs

Chaque article du mail porte deux liens courts (`/a/<id>/utile` et `/a/<id>/hors-sujet`, valables 60 jours). La page enregistre le clic par une petite étape automatique dans le navigateur : les robots qui pré-chargent les liens des mails ne comptent pas. Un seul avis par article et par lecteur, le dernier clic l'emporte. Écran **Retours des lecteurs** dans la console : bilan par thème, derniers avis, ajustements suggérés.

## Rôles et clients

- **Super-administrateur** : mot de passe `ECHO_ADMIN_PASSWORD`, voit tous les clients et l'écran **Clients** (`/admin/clients`).
- **Administrateur client** : mot de passe généré dans l'écran Clients, accès limité à son espace.
- Écran Clients : créer un client (configuration de départ en brouillon), créer / renouveler / révoquer le jeton du connecteur, créer / retirer l'accès console du client, suspendre un client. Les secrets ne sont affichés qu'une fois et stockés sous forme d'empreinte.

## Ajouter un client

1. Console › Clients › **Nouveau client** : l'espace est créé et le jeton du connecteur affiché une fois.
2. Compléter la configuration (thèmes, destinataires, consignes) puis publier.
3. Dans le compte Claude du client : ajouter le connecteur Echo avec ce jeton, installer la compétence `echo-veille`, créer la tâche planifiée.

(Ancienne méthode, encore acceptée : variable Vercel `ECHO_TOKEN_<SLUG>`.)

## Développement

```
npm install
npm run typecheck
npm run build
```

Le plan Vercel Hobby convient pour le développement et les tests. Il est réservé à un usage personnel et non commercial : passer au plan Pro avant de servir des clients.

## Planning par destinataire

Chaque destinataire peut avoir ses jours de réception (console › Destinataires › Rythme de réception). Sans réglage, il suit le planning général. L'heure est la même pour tous : une seule collecte et une seule analyse par jour.

- `lib/planning.ts` : calcul pur (lecteurs du jour, jours manqués, récap, choix du rattrapage), testé par `npm test`.
- `lib/rattrapage.ts` : plan du jour à partir de l'archive.
- `echo_lire_configuration` rend `planning_du_jour` et ne liste que les lecteurs servis aujourd'hui, avec pour chacun `recap_aujourdhui`, `groupe_essentiel` et, s'il n'est pas quotidien, `rattrapage` (identifiants d'articles déjà analysés).
- `echo_composer_mail` accepte `rattrapage: [{ id, action }]` : le serveur reprend les textes dans l'archive.
- `echo_archiver_envoi` : `destinataires: []` met un article en réserve ; `rattrapage_ids` inscrit les lecteurs sur les articles rattrapés.
- Tant qu'aucun lecteur n'a de rythme propre, le comportement est inchangé.
- La tâche planifiée Claude doit tourner tous les jours où au moins un lecteur est servi (la console le signale si un jour sort du planning général).

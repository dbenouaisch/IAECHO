# Echo : remise en route après une perte totale

Ce document permet de remettre Echo en service en partant de zéro : plus de compte Claude, plus d'ordinateur, plus de compte GitHub ou Vercel. Il accompagne le dossier de sauvegarde `Echo-Sauvegarde`. Comptez environ 1 h 30.

## 1. Les quatre briques d'Echo

| Brique | Rôle | Si elle disparaît |
|---|---|---|
| GitHub (dépôt `echo-agent`) | Le code du serveur et de la console | Plus de mise à jour possible ; le service continue |
| Vercel (projet `echo-agent`) | Fait tourner le serveur, la console et le connecteur `/api/mcp` | Plus de console, plus d'édition |
| Neon (base Postgres) | Configurations, historique, journal, dossiers, actions, retours | Toutes les données sont perdues, sauf le fichier de sauvegarde |
| Claude (compte avec tâches planifiées) | Le moteur : connecteurs Echo et Gmail, compétence `echo-veille`, deux tâches planifiées | Plus aucune édition ne part |

## 2. Ce que contient le dossier de sauvegarde

- `1-code/echo-agent.bundle` : le dépôt Git complet avec tout son historique.
- `1-code/echo-agent-source.zip` : le même code, en simple archive.
- `2-competence/echo-veille.zip` et `echo-veille/SKILL.md` : la compétence Claude.
- `3-taches-planifiees/` : le texte exact et les réglages des deux tâches planifiées.
- `4-donnees-clients/` : le fichier de sauvegarde de chaque client, téléchargé depuis la console (Réglages › Sauvegarde et restauration).
- `Remise-en-route-Echo.docx` : ce guide.

Le dossier ne contient **aucun mot de passe ni jeton**. Tous se recréent pendant la remise en route (voir la partie 6).

## 3. Selon ce qui est perdu

| Perte | Étapes à refaire |
|---|---|
| Un ordinateur seulement | Aucune : tout est en ligne |
| Le compte Claude | 5, 6, 7, 8, 9 |
| Le compte GitHub | 1, puis relier le projet Vercel au nouveau dépôt |
| Le compte Vercel (la base Neon y est rattachée) | 2, 3, 4, puis 5 (nouvelle adresse), 8, 9 |
| La base seulement | 2 (nouvelle base), 3, 4, 5 (nouveau jeton), 8, 9 |
| Tout | 1 à 9 |

## 4. Avant de commencer

- Un ordinateur avec Git installé (git-scm.com).
- Un compte GitHub, un compte Vercel (connexion avec GitHub), un compte Claude dont le forfait permet les tâches planifiées et les connecteurs personnalisés, et la boîte Gmail qui envoie les bulletins.
- Un gestionnaire de mots de passe pour ranger les secrets créés en route.

## 5. Les neuf étapes

### Étape 1 : remettre le code sur GitHub
1. Sur GitHub, créer un dépôt **privé** vide nommé `echo-agent` (sans README).
2. Dans un terminal, depuis le dossier `1-code` :

```
git clone echo-agent.bundle echo-agent
cd echo-agent
git remote set-url origin https://github.com/<votre-compte>/echo-agent.git
git push -u origin main
```

### Étape 2 : déployer sur Vercel
1. Vercel › Add New › Project : importer le dépôt `echo-agent`. Aucun réglage à changer.
2. Onglet Storage du projet : ajouter une base **Postgres (Neon)**, région Europe (Francfort). Vercel crée la variable `DATABASE_URL`.
3. Settings › Environment Variables : ajouter `ECHO_ADMIN_PASSWORD`, un mot de passe long (12 caractères au minimum) : c'est celui de l'administrateur général de la console.
4. Redeploy, puis ouvrir `https://<projet>.vercel.app/api/health` : la base doit être indiquée comme connectée.

Variables facultatives : `ECHO_PUBLIC_URL` (adresse publique si un nom de domaine est utilisé).

### Étape 3 : ouvrir la console et retrouver le client
1. Ouvrir `https://<projet>.vercel.app/login`, laisser l'identifiant vide et saisir `ECHO_ADMIN_PASSWORD`.
2. Le client Ideal Audition est créé automatiquement au premier accès, avec une configuration de départ. Pour un autre client : page Clients › Nouveau client, avec le même identifiant court (slug) que dans le fichier de sauvegarde.

### Étape 4 : restaurer les données
1. Dans l'espace du client : Réglages › Sauvegarde et restauration › Restaurer depuis un fichier, choisir le fichier de `4-donnees-clients`.
2. La configuration arrive dans un **brouillon** : la relire, puis la publier. L'historique, le journal, les dossiers, les actions et les retours sont complétés sans doublon.

### Étape 5 : relier Claude au serveur
1. Console › Clients : créer le **jeton du connecteur** du client et le copier (il n'est affiché qu'une fois).
2. Dans Claude, réglages des connecteurs : ajouter un connecteur personnalisé nommé `Echo`, adresse `https://<projet>.vercel.app/api/mcp`, en-tête `Authorization: Bearer <jeton>`.
3. Connecter aussi **Gmail** avec la boîte qui envoie les bulletins.

### Étape 6 : remettre la compétence
Dans Claude, ajouter la compétence à partir de `2-competence/echo-veille.zip` (ou demander à Claude : « crée la compétence echo-veille à partir de ce fichier » en joignant `SKILL.md`).

### Étape 7 : recréer les deux tâches planifiées
Les textes exacts sont dans `3-taches-planifiees`. Le plus simple : joindre les deux fichiers à Claude et demander « crée ces deux tâches planifiées telles quelles ».
- **Echo – veille quotidienne <client>** : du lundi au vendredi à 7 h 50 (Paris), modèle Opus, connecteurs Echo et Gmail, approbation automatique.
- **Echo – envoi immédiat <client>** : sans horaire, déclenchée par API.

### Étape 8 : rebrancher le bouton « Envoyer maintenant »
1. Dans Claude, ouvrir la tâche « envoi immédiat », activer le déclenchement par API, copier l'adresse (`…/routines/trig_…/fire`) et la clé (`sk-ant-…`).
2. Console › Destinataires › Envoi immédiat (administrateur général) : coller l'adresse et la clé.

### Étape 9 : vérifier
1. Tableau de bord du client : toutes les vérifications doivent être vertes.
2. Console › Clients : recréer l'accès console du client (identifiant et mot de passe) et le lui transmettre.
3. Envoyer une édition à soi-même avec « Envoyer maintenant », puis contrôler l'édition du lendemain 7 h 50 dans Éditions.

## 6. Les secrets : aucun n'est dans le dossier

| Secret | Où il vit | Après une perte |
|---|---|---|
| Accès aux comptes GitHub, Vercel, Claude, Gmail (et codes de secours de la double authentification) | Gestionnaire de mots de passe | À conserver : c'est le seul vrai point faible |
| `ECHO_ADMIN_PASSWORD` | Variable Vercel | En choisir un nouveau |
| `DATABASE_URL` | Variable Vercel, créée par Neon | Recréée avec la nouvelle base |
| Jeton du connecteur | Console (empreinte en base) et connecteur Claude | En créer un nouveau dans la console |
| Mot de passe console du client | Console (empreinte en base) | En définir un nouveau |
| Clé de déclenchement de l'envoi immédiat | Claude, et chiffrée en base | En générer une nouvelle dans Claude |

À savoir : la clé de déclenchement est chiffrée avec `ECHO_ADMIN_PASSWORD` et `DATABASE_URL`. Si l'une de ces deux valeurs change, il faut la ressaisir (étape 8), et les sessions ouvertes sont fermées.

## 7. Si l'adresse du serveur change

- Mettre la nouvelle adresse dans le connecteur Echo de Claude.
- Les liens « Utile / Hors sujet » des anciens mails ne fonctionnent plus ; ceux des nouveaux mails utilisent la nouvelle adresse.
- Communiquer la nouvelle adresse de connexion aux clients.

## 8. Garder la sauvegarde à jour

- **Données** : télécharger le fichier de sauvegarde de chaque client après chaque changement important de configuration, et au moins une fois par mois (Réglages › Sauvegarde et restauration). Le ranger dans `4-donnees-clients`.
- **Code** : il est sur GitHub à chaque modification. Pour rafraîchir le dossier : `git bundle create echo-agent.bundle --all` depuis le dépôt.
- **Compétence et tâches** : à remettre dans le dossier lorsqu'elles changent.
- **Rangement** : garder au moins trois copies du dossier, à des endroits qui ne dépendent pas les uns des autres (un espace en ligne sur un autre compte que celui de Claude, une clé USB hors du domicile, une personne de confiance).

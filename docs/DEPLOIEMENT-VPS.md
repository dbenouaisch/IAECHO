# Echo sur le VPS partagé (socle IAPLATEFORME)

Même architecture qu'AFNOR et ORL : le socle `~/plateforme` (dépôt IAPLATEFORME) fournit le HTTPS (Caddy),
le PostgreSQL commun (réseau `bases`) et sa sauvegarde de nuit. Echo est servi à **https://DOMAINE/echo** ; il garde
sa propre connexion (super-administrateur, accès client), indépendante d'IAMDM.

Le moteur ne change pas : les tâches planifiées Claude (7 h 50 et « Envoyer maintenant »), la compétence echo-veille
et le connecteur Gmail. Seule l'adresse du connecteur Echo change.

## Ce qui est mutualisé
| Élément | Fourni par |
|---|---|
| HTTPS, adresse `/echo` | Caddy du socle (bloc `/echo` → `echo-app:3000`) |
| Base de données | PostgreSQL 16 du socle : base `echo`, utilisateur `echo` |
| Sauvegarde | `~/plateforme/sauvegarde-bases.sh`, chaque nuit à 2 h 45 |
| Application | **Seul conteneur ajouté** : `echo-app` (ce dépôt) |

## 1. Préparer le socle (une fois)
`~/plateforme` sur le VPS n'est pas un dépôt Git : ses fichiers sont copiés depuis le Mac par `mettre-a-jour-plateforme.sh`.
```bash
# Sur le Mac, dans le dépôt IAPLATEFORME à jour (branche main après fusion de la demande « Ajout d'Echo au socle ») :
bash ~/Code/IAPLATEFORME/mettre-a-jour-plateforme.sh   # copie le socle (Caddyfile avec /echo, scripts) et recharge Caddy
# Puis sur le VPS :
~/plateforme/ajouter-base-echo.sh                      # crée la base echo et son mot de passe
```

## 2. Installer Echo
```bash
git clone https://github.com/dbenouaisch/IAECHO.git ~/IAECHO && ~/IAECHO/deploy/installer-vps.sh
```
Le script :
- écrit `~/IAECHO/.env` (domaine et mot de passe de base repris du socle) ;
- demande le mot de passe de la console : **reprendre celui de Vercel** (`ECHO_ADMIN_PASSWORD`) ;
- propose de **reprendre les données de Neon** (`deploy/reprendre-neon.sh`) : coller la valeur de `DATABASE_URL`
  du projet Vercel. Clients, configuration, historique, dossiers, avis et jetons sont copiés, et la clé de chiffrement de
  l'ancien serveur est gardée (`ECHO_CLE_SECRETS`) pour que le jeton « Envoyer maintenant » reste lisible ;
- construit, démarre et attend `https://DOMAINE/echo/api/health`.

## 3. Essai en parallèle de Vercel (2 ou 3 jours, facultatif)
Les deux Echo ont des bases indépendantes : Vercel continue l'édition réelle de 7 h 50, le VPS fait la sienne, réservée aux adresses d'essai.

1. À l'installation, donner son adresse quand le script demande les « adresses d'essai » (`ECHO_PREPARATION_ADRESSES` dans `~/IAECHO/.env`).
   Le VPS est alors en **mode préparation** : tout envoi vers une autre adresse est refusé (test ou réel), « Envoyer maintenant » est
   bloqué (il lancerait la vraie tâche, reliée à Vercel), un bandeau le rappelle dans la console.
2. Console du VPS › Destinataires : ne laisser actif que soi.
3. Claude › Connecteurs : **ajouter** un connecteur « Echo VPS » (`https://DOMAINE/echo/api/mcp`, même jeton). Ne pas toucher au connecteur « Echo ».
4. Créer une tâche planifiée « Echo VPS – essai » (vers 8 h 20, du lundi au vendredi) reliée au seul connecteur « Echo VPS » (et Gmail), avec cette consigne :
   > Utilise la compétence echo-veille pour produire et envoyer l'édition du jour de la veille Echo, sur le connecteur « Echo VPS » uniquement (jamais le connecteur « Echo »). Paramètres : mode reel ; destinataires : ceux de la configuration publiée, limités aux adresses autorisées de `preparation` dans echo_lire_configuration. Après l'envoi, archive avec echo_archiver_envoi puis enregistre le compte rendu avec echo_journaliser_execution, même s'il n'y a rien à envoyer. Termine par un compte rendu de 3 lignes.
5. Chaque matin : comparer les deux mails (sujets, flux lus depuis OVH, mise en page, liens « Utile »). Les éditions doublent la consommation du forfait Claude pendant l'essai.

**Fin de l'essai** (le jour de la bascule) :
```bash
~/IAECHO/deploy/reprendre-neon.sh --refaire     # données du jour depuis Neon (confirmation + copie de sécurité)
sed -i 's/^ECHO_PREPARATION_ADRESSES=.*/ECHO_PREPARATION_ADRESSES=/' ~/IAECHO/.env && cd ~/IAECHO && docker compose up -d
```
Puis supprimer la tâche « Echo VPS – essai » et le connecteur « Echo VPS », et suivre la bascule ci-dessous.

## 4. Bascule (un après-midi, après l'édition du matin)
1. Contrôles : `https://DOMAINE/echo/api/health`, puis `?flux=1` (flux lisibles depuis le VPS) ; connexion à la console `https://DOMAINE/echo/admin`.
2. Dans Claude, connecteur **Echo** : remplacer l'adresse par `https://DOMAINE/echo/api/mcp` (même jeton Bearer).
3. Console › Destinataires : vérifier que « Envoyer maintenant » fonctionne (sinon ressaisir l'adresse et le jeton du déclencheur).
4. Lancer une édition en mode test ; vérifier le mail et les liens « Utile / Hors sujet » (ils pointent désormais vers `/echo/a/…`).
5. Vercel : variable `ECHO_REDIRECTION` = `https://DOMAINE/echo`, puis redéployer (dépôt echo-agent, demande #2) : liens des anciens mails, console et connecteur renvoient vers le VPS. Garder le projet 60 jours, puis le supprimer.

Après la bascule, ne plus rien modifier dans Neon : les données vivent dans la base `echo` du socle.

## Mise à jour
```bash
~/plateforme/mettre-a-jour.sh IAECHO        # depuis le Mac : bash ~/Code/IAPLATEFORME/mettre-a-jour-iaecho.sh
```
Les tables se mettent à jour d'elles-mêmes au premier appel après le démarrage.

## Envoi des mails par le serveur
Console › Le mail › Envoi des mails (Gmail avec mot de passe d'application, ou autre SMTP). Le VPS doit pouvoir joindre le
serveur SMTP en sortie (ports 465 ou 587).

## Restaurer
Les copies de nuit sont dans `~/plateforme/sauvegardes/echo-*.dump` :
```bash
cd ~/plateforme && docker compose exec -T postgres pg_restore -U postgres --no-owner --role=echo -d echo --clean --if-exists < sauvegardes/echo-AAAA-MM-JJ_HHMM.dump
```

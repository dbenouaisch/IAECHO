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

## 3. Bascule (un après-midi, après l'édition du matin)
1. Contrôles : `https://DOMAINE/echo/api/health`, puis `?flux=1` (flux lisibles depuis le VPS) ; connexion à la console `https://DOMAINE/echo/admin`.
2. Dans Claude, connecteur **Echo** : remplacer l'adresse par `https://DOMAINE/echo/api/mcp` (même jeton Bearer).
3. Console › Destinataires : vérifier que « Envoyer maintenant » fonctionne (sinon ressaisir l'adresse et le jeton du déclencheur).
4. Lancer une édition en mode test ; vérifier le mail et les liens « Utile / Hors sujet » (ils pointent désormais vers `/echo/a/…`).
5. Vercel : laisser le projet 60 jours (liens des anciens mails), puis le supprimer.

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

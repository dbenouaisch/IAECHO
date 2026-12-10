# Echo : mettre en route un nouveau client

Ce guide est pour l'administrateur Echo. Il décrit, dans l'ordre, tout ce qu'il faut faire pour qu'un nouveau client reçoive sa veille, depuis la création de son espace jusqu'à la première édition automatique. Comptez une demi-journée de réglage avec le client, puis 30 minutes d'installation de son côté.

## 1. Qui fait quoi

| Brique | Où elle vit | Qui s'en occupe |
|---|---|---|
| Espace du client : configuration, historique, lecteurs, mémoire | Console Echo (votre serveur Vercel et votre base Neon) | Vous |
| Moteur : connecteurs Echo et Gmail, compétence echo-veille, deux tâches planifiées | Compte Claude du client | Le client, avec le guide d'installation |
| Envoi des bulletins | Boîte Gmail du client | Le client |
| Bouton « Envoyer maintenant » | Console (adresse et clé de déclenchement venant du compte Claude du client) | Le client génère, vous enregistrez |

La console ne peut ni créer ni modifier les tâches d'un compte Claude client, ni voir sa consommation : elle ne fait que déclencher l'envoi immédiat.

## 2. Avant de commencer

1. **Forfait Claude du client** : vérifiez qu'il permet les tâches planifiées, les connecteurs personnalisés et le déclenchement d'une tâche par API.
2. **Vercel** : l'offre gratuite est réservée à un usage non commercial. Passez en offre payante avant le premier client facturé.
3. **Données personnelles** : les lecteurs doivent savoir que leurs clics et ouvertures d'articles sont notés pour adapter leur bulletin. Le pied de mail le dit ; prévoyez la même mention dans votre contrat ou vos conditions.
4. **Rendez-vous de cadrage** avec le client (1 h à 2 h) pour remplir ensemble le dossier d'entreprise et les thèmes. C'est ce qui fait la qualité de la veille.

## 3. Les étapes

### Étape 1 : créer le client

1. Console › **Clients** › **Nouveau client** : nom de l'entreprise et code court (par exemple `acme`), puis **Créer le client**.
2. Le **jeton du connecteur** s'affiche une seule fois. Copiez-le dans votre gestionnaire de mots de passe. S'il est perdu : **Renouveler le jeton**.

Le client part d'une configuration de départ en brouillon, sans thèmes ni destinataires.

### Étape 2 : remplir le dossier d'entreprise

Console › espace du client › **Dossier d'entreprise**. Chaque tableau se trie, se filtre et accepte le collage d'une liste.

| Tableau | Ce qu'il change |
|---|---|
| Implantations | Rapproche un fait local du site le plus proche (« près de votre centre de… »). |
| Concurrents | Recherchés chaque jour ; tout mouvement est qualifié et comparé à l'offre du client. |
| Fournisseurs et marques | Produits, prix, rachats chez eux. |
| Partenaires | Assureurs, réseaux, financeurs : un changement de leurs règles touche les ventes. |
| Chiffres clés | Permettent de chiffrer l'enjeu d'un article (« concerne 40 % de vos ventes »). |
| Projets et priorités | Un signal lié à un projet en cours monte en priorité. |
| Calendrier | Les dates à ne pas manquer. |
| Organismes à surveiller | Autorités, syndicats, financeurs : Echo vérifie que chacun a été consulté récemment et relance ceux restés silencieux. |

Les listes Concurrents, Fournisseurs et Partenaires alimentent automatiquement les recherches et les consignes : ne les recopiez pas ailleurs.

### Étape 3 : thèmes, recherches et sources

Console › **Thèmes et recherches** (recherches web) et **Sources et organismes** (flux RSS).

1. **Thèmes** : les sections du bulletin (6 à 8 en général). Pour chacun, la priorité et la **Nouveauté** : « Fraîcheur habituelle » pour l'actualité, « Jamais vu » (14 jours) pour les sujets que la presse relaie tard, comme la réglementation.
2. **Recherches** : sous chaque thème, ce qu'Echo cherche sur le web (mots-clés, précisions, mots à exclure). Une recherche peut se compléter automatiquement depuis le dossier d'entreprise.
3. **Sources** : les flux RSS lus chaque matin. Filtre « Tout garder » pour la presse spécialisée, « Pertinent seulement » pour une source générale. Pour tester un flux avant de l'ajouter : `https://<console>/api/flux?url=<adresse du flux>`. Pour trouver le flux d'un site : `https://<console>/api/sites/<site1>__<site2>` (une fois connecté à la console, dans le même navigateur).

Ne contournez jamais un site qui refuse la lecture automatique (robots.txt, erreur 403) : ajoutez-le plutôt aux organismes à surveiller.

### Étape 4 : consignes, identité et réglages

1. **Consignes à Claude** : contexte de l'entreprise (qui elle est, son offre, ses lecteurs) et critères de pertinence (ce qui compte, ce qu'il faut écarter).
2. **Identité du mail** : nom de l'agent, objet, couleurs, logo.
3. **Réglages** : jours d'envoi, jour du récapitulatif, fraîcheur, note minimale, nombre d'articles, **adresse d'alerte** (la vôtre, ou celle du client, ou les deux selon votre contrat).

### Étape 5 : destinataires

Console › **Destinataires** : nom, adresse, thèmes suivis et format (complet ou essentiel). Chaque lecteur ne reçoit que ses thèmes, et ses avis ne jouent que sur son mail.

### Étape 6 : publier

Dans la barre du haut, **Publier** le brouillon. Le tableau de bord affiche ensuite les vérifications : corrigez tout ce qui est en orange ou en rouge.

### Étape 7 : créer l'accès console du client

1. Console › **Clients** › carte du client › **Accès console du client** › **Créer l'accès**.
2. Ajustez l'identifiant si besoin et définissez le mot de passe (ou **Générer un mot de passe sûr**). L'œil et le bouton **Copier** permettent de le relire.
3. Copiez le **message type** proposé : il contient l'adresse et l'identifiant, sans le mot de passe.

### Étape 8 : préparer et remettre le dossier client

1. Dans `1-veille-quotidienne.txt` et `2-envoi-immediat.txt`, remplacez `<Client>` par le nom du client et `<adresse d'alerte>` par l'adresse convenue.
2. Si la compétence echo-veille a évolué, remplacez `echo-veille.zip` par la dernière version (dossier `skills/echo-veille` du dépôt).
3. Remettez au client, **par des canaux séparés** :
- le dossier d'installation et le message type (par mail) ;
- le mot de passe de la console (par téléphone, SMS ou gestionnaire de mots de passe partagé) ;
- le jeton du connecteur (même précaution, jamais dans le même message que l'adresse).

### Étape 9 : brancher le bouton « Envoyer maintenant »

1. Le client vous transmet l'adresse (`…/routines/trig_…/fire`) et la clé (`sk-ant-…`) du déclencheur de sa tâche « envoi immédiat ».
2. Console › espace du client › **Destinataires** › **Réglage de l'envoi immédiat** : collez l'**adresse du déclencheur** et la **clé**, puis enregistrez. La clé est chiffrée et n'est plus jamais affichée.
3. Ne conservez pas la clé ailleurs. En cas de perte, le client en génère une nouvelle.

### Étape 10 : tester

1. **Tableau de bord** : toutes les vérifications sont vertes, le connecteur a été vu récemment.
2. **Envoyer maintenant**, en ne sélectionnant que vous-même : le bulletin arrive en quelques minutes. S'il n'arrive pas, la page **Éditions** et le mail d'alerte donnent la cause.
3. Le lendemain, un jour de semaine : l'édition de 7 h 50 apparaît dans **Éditions** avec le compte rendu, les articles retenus et les rejets.

## 4. La première semaine

- **Chaque matin** : un coup d'œil à **Éditions** (articles collectés, retenus, rejets par raison, recherches sans résultat).
- **Fin de semaine** : faites le point avec le client ; ajustez les thèmes trop bavards (mots à exclure, priorité) ou trop silencieux (sources, mots-clés).
- **Apprentissage** : la page du même nom montre ce qu'Echo apprend seul (lectures, recherches, sources, seuils). Rien à régler.
- **Tendances émergentes** : premières tendances après 28 jours de mémoire.

## 5. Ensuite, chaque mois

- **Sauvegarde** : Réglages › **Sauvegarde et restauration** › **Télécharger la sauvegarde**. Rangez le fichier avec le dossier de remise en route, hors de votre ordinateur.
- **Mises à jour de la compétence** : à chaque nouvelle version, envoyez-la à chaque client, qui l'enregistre dans son compte Claude. C'est la seule opération à refaire client par client.
- **Valeur** : le tableau de bord montre ce qu'Echo apporte et ce qu'il rapporte au client, chiffré sur 30 jours. C'est votre support pour le point mensuel.

## 6. Liste de contrôle

| À faire | Où |
|---|---|
| Client créé, jeton copié en lieu sûr | Console › Clients |
| Dossier d'entreprise rempli | Console › Dossier d'entreprise |
| Thèmes, recherches et sources réglés | Console › Thèmes et recherches, Sources et organismes |
| Consignes, identité, réglages, adresse d'alerte | Console › Consignes, Identité, Réglages |
| Destinataires et leurs thèmes | Console › Destinataires |
| Configuration publiée, vérifications vertes | Console › Tableau de bord |
| Accès console créé, message type envoyé | Console › Clients |
| Dossier client préparé et remis, secrets par canaux séparés | Mail et téléphone |
| Connecteurs, compétence et tâches installés chez le client | Compte Claude du client |
| Adresse et clé de déclenchement enregistrées | Console › Destinataires |
| Envoi de test reçu | Votre boîte |
| Première édition automatique reçue | Console › Éditions |

## 7. Dépannage

| Symptôme | Cause probable et remède |
|---|---|
| Le connecteur Echo est refusé dans Claude | Jeton mal copié (espace en trop, mot Bearer manquant) ou renouvelé depuis. Renouvelez-le et transmettez le nouveau. |
| « Envoyer maintenant » répond une erreur | Adresse ou clé de déclenchement fausse ou régénérée. Faites-la régénérer par le client et ressaisissez-la. |
| Pas d'édition le matin, pas d'alerte | La tâche du client attend une approbation, ou elle est en pause. Le client vérifie que l'approbation automatique est activée. |
| Mail d'alerte « Échec de l'édition » | Il donne la cause : le plus souvent un connecteur à reconnecter chez le client. |
| Bulletins trop longs ou hors sujet | Relevez la note minimale, ajoutez des mots à exclure, passez le thème en priorité normale. |
| Bulletins vides plusieurs jours | Page Éditions : recherches sans résultat ou rejets « trop ancien ». Ajoutez des sources ou passez le thème en « Jamais vu ». |
| Un lecteur ne reçoit rien | Destinataire inactif, aucun thème coché, ou bulletin dans ses indésirables. |

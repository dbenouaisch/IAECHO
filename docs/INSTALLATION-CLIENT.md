# Echo : installer votre agent de veille

Ce guide vous accompagne pour mettre Echo en service dans votre compte Claude. Comptez environ 30 minutes, en une seule fois. Vous n'avez rien à programmer : chaque étape se fait à l'écran, dans Claude ou dans la console Echo.

## 1. Ce qu'Echo fait pour vous

- Chaque matin de semaine, Echo lit la presse spécialisée, les sources officielles et le web à votre place.
- Il note chaque article selon ce qui compte pour votre entreprise, écarte le bruit et vous envoie un bulletin court : l'essentiel du jour, les articles retenus avec leur enjeu, et ce qu'il recommande de faire.
- Il retient ce que vous lisez et ce que vous jugez utile, et s'améliore seul d'une édition à l'autre.

Votre administrateur Echo règle la veille avec vous (thèmes, concurrents, destinataires). De votre côté, Echo tourne dans votre propre compte Claude et envoie les bulletins depuis votre propre boîte Gmail.

## 2. Ce qu'il vous faut

| Élément | Précision |
|---|---|
| Un compte Claude | Avec un forfait qui permet les tâches planifiées et les connecteurs personnalisés. Votre administrateur Echo vous indique le forfait adapté. |
| Une boîte Gmail | Celle d'où partiront les bulletins. Une adresse dédiée (par exemple veille@votre-domaine) est conseillée. |
| Un ordinateur | Avec un navigateur récent, pour l'installation uniquement. |

Votre administrateur Echo vous remet, **par des canaux séparés** :

| Ce que vous recevez | À quoi ça sert |
|---|---|
| Ce dossier | Ce guide, la compétence Echo et le texte des deux tâches planifiées. |
| L'adresse de la console, votre identifiant et votre mot de passe | Accéder à votre espace Echo pour suivre et régler votre veille. |
| Le jeton du connecteur | Une longue clé secrète qui relie votre compte Claude à votre espace Echo. |

Le jeton et le mot de passe sont confidentiels : ne les transférez à personne et ne les collez nulle part ailleurs qu'aux endroits indiqués ci-dessous.

## 3. Contenu du dossier

| Fichier | Rôle |
|---|---|
| Guide-installation-Echo.docx | Ce guide. |
| echo-veille.zip | La compétence Echo : la méthode que Claude suit pour produire chaque bulletin. |
| 1-veille-quotidienne.txt | Le texte de la tâche planifiée du matin. |
| 2-envoi-immediat.txt | Le texte de la tâche déclenchée par le bouton « Envoyer maintenant ». |

## 4. L'installation, étape par étape

### Étape 1 : vous connecter à votre console Echo

1. Ouvrez l'adresse de la console que vous a remise votre administrateur.
2. Saisissez votre identifiant et votre mot de passe.
3. Cochez « Se souvenir de cet appareil » : vous n'aurez plus à vous reconnecter pendant 6 mois.

Vous arrivez sur le tableau de bord de votre veille. Gardez cet onglet ouvert : il vous servira à vérifier l'installation à la fin.

### Étape 2 : relier Claude à Echo (connecteur Echo)

1. Dans Claude, ouvrez les réglages, rubrique des connecteurs, et choisissez d'ajouter un connecteur personnalisé.
2. Renseignez :
- **Nom** : `Echo`
- **Adresse** : celle de la console suivie de `/api/mcp` (par exemple `https://adresse-de-la-console/api/mcp`)
- **En-tête d'authentification** : `Authorization`, avec pour valeur `Bearer ` suivi de votre jeton (le mot Bearer, une espace, puis le jeton)
3. Enregistrez. Le connecteur doit apparaître comme connecté.

Si l'écran ne propose pas de saisir un en-tête, arrêtez-vous ici et prévenez votre administrateur : il vous indiquera la marche à suivre.

### Étape 3 : relier Claude à votre boîte Gmail

1. Dans les connecteurs de Claude, activez **Gmail**.
2. Connectez-vous avec la boîte d'où partiront les bulletins et acceptez les autorisations demandées. Echo s'en sert uniquement pour envoyer les bulletins aux destinataires prévus et, en cas de problème, une alerte.

### Étape 4 : ajouter la compétence Echo

1. Dans Claude, ouvrez la rubrique des compétences (skills) et ajoutez une compétence à partir du fichier `echo-veille.zip`.
2. Vérifiez qu'elle apparaît sous le nom **echo-veille** et qu'elle est activée.

Autre possibilité : ouvrez une conversation dans Claude, joignez `echo-veille.zip` et demandez « Crée la compétence echo-veille à partir de ce fichier ». Validez la proposition qui s'affiche.

### Étape 5 : créer les deux tâches planifiées

Le plus simple est de le demander à Claude :

1. Ouvrez une nouvelle conversation dans Claude.
2. Joignez les deux fichiers `1-veille-quotidienne.txt` et `2-envoi-immediat.txt`.
3. Écrivez : « Crée ces deux tâches planifiées exactement comme décrit dans les fichiers. »
4. Validez les deux tâches proposées.

Vérifiez ensuite, dans la liste de vos tâches planifiées :
- **Echo – veille quotidienne** : du lundi au vendredi à 7 h 50, heure de Paris ; connecteurs Echo et Gmail ; compétence echo-veille.
- **Echo – envoi immédiat** : sans horaire.
- Pour les deux : l'**approbation automatique** est activée. Sans elle, la tâche s'arrête en attendant une validation que personne ne donne à 7 h 50.

### Étape 6 : activer le bouton « Envoyer maintenant »

Ce bouton de la console déclenche la tâche « Echo – envoi immédiat » de votre compte. Il lui faut une adresse et une clé de déclenchement.

1. Dans Claude, ouvrez la tâche **Echo – envoi immédiat** et activez son **déclenchement par API**.
2. Claude affiche une adresse (qui se termine par `/fire`) et une clé (qui commence par `sk-ant-`). La clé n'est affichée qu'une seule fois.
3. Transmettez l'adresse et la clé à votre administrateur Echo **par un canal sûr et séparé**, par exemple l'adresse par mail et la clé par téléphone ou dans un gestionnaire de mots de passe partagé. Il les enregistre dans la console, où la clé est chiffrée.

Ne conservez pas la clé dans un mail ou un document : si elle est perdue, il suffit d'en générer une nouvelle.

### Étape 7 : vérifier que tout fonctionne

1. Prévenez votre administrateur que l'installation est faite. Il lance un premier envoi de test.
2. Vous recevez un bulletin dans les minutes qui suivent. Vérifiez qu'il arrive bien dans votre boîte de réception et non dans les indésirables.
3. Dans la console, la page **Éditions** montre ce qui a été envoyé, à qui, et ce qui a été écarté.
4. Le lendemain matin, un jour de semaine, la première édition automatique arrive vers 8 h.

## 5. Au quotidien

- **Rien à faire.** Echo tourne seul. Les jours sans nouveauté, il n'envoie rien.
- **Utile / Hors sujet** : sous chaque article, deux liens permettent de donner votre avis en un clic. Facultatif, mais c'est ce qui affine le plus vite votre propre bulletin. Vos avis ne jouent que sur votre mail, pas sur celui de vos collègues.
- **Lecture des articles** : les liens passent par Echo, qui note les articles que vous ouvrez pour adapter votre bulletin, puis vous renvoie aussitôt vers l'article. Ces données ne servent qu'à votre veille.
- **La console** sert à consulter et à régler : ajouter un destinataire, un concurrent, une source, corriger un avis. Une modification part dans un brouillon, à publier pour qu'elle s'applique.

## 6. Mises à jour

Votre administrateur peut vous transmettre une nouvelle version de la compétence Echo. Il suffit de l'enregistrer à la place de l'ancienne, comme à l'étape 4. Les réglages, l'historique et les avis sont conservés : ils sont dans votre espace Echo, pas dans la compétence.

## 7. En cas de problème

| Ce que vous constatez | Ce qu'il faut faire |
|---|---|
| Un mail « [Echo] Échec de l'édition du jour » | Il explique la cause. Transférez-le à votre administrateur. |
| Aucun bulletin un jour de semaine | Normal s'il n'y avait rien de nouveau. Sinon, regardez la page Éditions de la console, puis prévenez votre administrateur. |
| Le connecteur Echo apparaît déconnecté | Le jeton a peut-être été renouvelé. Demandez le nouveau jeton à votre administrateur et remplacez-le à l'étape 2. |
| Le bouton « Envoyer maintenant » ne fait rien | La clé de déclenchement a peut-être changé. Refaites l'étape 6. |
| Vous avez perdu votre mot de passe de console | Votre administrateur vous en définit un nouveau. |

## 8. Sécurité et confidentialité

- Le jeton du connecteur et la clé de déclenchement donnent accès à votre veille : ne les partagez pas. En cas de doute, votre administrateur en génère de nouveaux en un clic, et les anciens cessent aussitôt de fonctionner.
- Les bulletins partent de votre boîte Gmail, vers les seuls destinataires enregistrés dans votre configuration.
- Echo ne lit que des sources publiques et respecte les sites qui refusent la lecture automatique.

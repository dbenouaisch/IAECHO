<!-- Copie de ~/Code/IAPLATEFORME/consignes/IA-commun.md, faite par consignes/diffuser.sh. Ne pas modifier ici. -->
# Consignes communes — projets Idéal Audition (IAMDM et les applications qui passent par elle)

Ce fichier vaut pour les projets Idéal Audition seulement. Il est recopié dans chaque projet (`.claude/rules/`)
par `consignes/diffuser.sh`. Le `CLAUDE.md` du projet ne dit que ce qui lui est propre ;
en cas de contradiction, **le fichier du projet prime**.

## Qui lit, qui utilise
- Je suis Dan Benouaisch (dans IAMDM : compte « Dan », administrateur). Ne pas confondre avec Dan Bettach, une autre personne.
- Je ne suis pas développeur : réponses en français, phrases courtes, sans jargon.
- Utilisateurs des applications : direction, siège, boutiques. Non techniques, peu de temps.
  Tout doit rester léger, simple, évolutif. Pas de règle bloquante en plus sans demande.

## Façon de travailler
- À chaque message : étape finie, étape commencée, reste à faire. Dans un travail en plusieurs étapes (un lot…), à chaque étape terminée : l’avancement en % du tout, puis la liste des étapes qui restent, chacune avec le % qu’elle représente.
- Une question de faisabilité appelle une réponse, pas du code. On code après feu vert.
- Avant un lot : un plan court, à faire valider.
- Règles métier d'abord, en fonctions pures testées ; puis base, API, écrans.
- Un commit par étape cohérente, message en français. Pousser seulement après validation.
- Avant de dire « c'est fait » : tests, lint et build lancés, résultat montré.

## Règles communes
- Jamais de secret dans un dépôt : variables d'environnement, décrites dans `.env.example`.
- Ne jamais inventer une donnée (prix, adresse, garantie, chiffre) : « Information à compléter ».
- Pas de suppression de données métier : on désactive, on ferme.
- Contrôle des droits toujours côté serveur.
- Connexion par la porte d'entrée d'IAMDM ; les comptes et les accès se gèrent dans IAMDM.

## Textes et écrans
- Français, chaleureux. Boutons à l'infinitif (« Ouvrir un centre »).
- Statuts en badges toujours écrits, jamais la couleur seule. Cibles ≥ 44 px.
- Vocabulaire des classes : `badge` (+ `badge-ok`, `-vigilance`, `-critique`, `-info`, `-neutre`) = un statut écrit ; `pastille` = un filtre qu'on clique ; `point-etat` = un petit point de couleur à côté d'un texte.
- Couleurs dans le thème central (`globals.css`), jamais codées en dur ailleurs.
- Choix unique dans une liste longue : on tape les premières lettres, jamais un long menu déroulant.
- Dates et heures affichées à l'heure de Paris, au format français : règle commune `dates.ts` (copie d'IAMDM) ; toute mise en forme locale précise `timeZone: 'Europe/Paris'`.
- Titre d'onglet : « Page · Application » (ex. « Audit · Qualité ») ; accueil : « Application · Idéal Audition ».

## Gabarit des fiches (standard, décembre 2026)
Toute fiche d'un élément (personne, centre, société, audit, ticket…) suit le même gabarit. Modèle de référence :
IAMDM, `src/components/ui/Fiche.tsx`, `Panneau.tsx`, `HistoriqueFiche.tsx` ; détail dans `docs/NORME-UI.md` d'IAMDM.
Ces pièces (`Fiche.tsx`, `Panneau.tsx`, `ChoixCherchable.tsx`, `PageMessage.tsx`, `ListeInteractive.tsx` (liste commune), `Formulaire.tsx` (formulaire commun : chaque application lui donne ses réglages propres), `gabarit-fiche.css`, qui porte aussi le champ `.saisie`) sont **modifiées dans IAMDM seulement**, puis recopiées dans
`src/components/gabarit/` des autres applications par `bash ~/Code/IAPLATEFORME/consignes/diffuser-gabarit.sh`. Echo, écrit autrement, s'en inspire sans les recopier.
- **En-tête** compact : sur-titre (type · code), nom, une phrase utile, badges de statut à droite.
- **Barre d'actions** juste dessous, toujours au même endroit : « ← Retour à la liste » à gauche ; à droite les contacts en un clic
  (Appeler, Écrire, Itinéraire) puis « Modifier… » ; un seul bouton orange au plus (l'action principale).
- **Grille de cartes, une par catégorie** (1 / 2 / 3 colonnes) : petit titre en capitales avec icône et compteur,
  informations en libellé discret + valeur nette sur deux colonnes, « Information à compléter » si vide.
- **Sans défiler** à l'ordinateur (1440 × 900) : listes courtes (3 à 5 lignes puis « Voir tout »), le passé replié.
- Carte **Historique** toujours présente, en dernier : les derniers changements en phrases, date et auteur.
- **Modifier** = panneau qui glisse depuis la droite (monte du bas sur téléphone), la fiche reste visible ;
  il se ferme seul après l'enregistrement, la saisie n'est pas perdue si on le ferme.
- **Téléphone** : sommaire en pastilles en haut, qui mène à chaque carte. Aucun défilement horizontal.
- Petites actions sur une ligne (retirer, terminer) : icône discrète à droite de la ligne, avec bulle d'aide, cible ≥ 44 px.

## Garde-fous de la charte
`test/charte.test.ts` (source : `IAPLATEFORME/consignes/tests/`, recopié par `diffuser-gabarit.sh`) tourne avec `npm test` :
copie du gabarit modifiée à la main, nouvelle couleur en dur, bouton ou lien < 44 px, titre d'onglet hors règle.
Couleurs déjà là (cartes, graphiques) : listées dans `test/charte-couleurs-connues.txt`, à résorber peu à peu.
Exception assumée : écrire `charte: permis` sur la ligne.

## Plateforme
- Dépôts GitHub `dbenouaisch/<PROJET>`, clonés dans `~/Code/<PROJET>`.
- VPS OVH partagé (`ubuntu@51.83.77.228`, https://vps-3d0d8092.vps.ovh.net), socle IAPLATEFORME (`~/plateforme` sur le VPS) :
  Caddy (HTTPS), PostgreSQL commun, sauvegarde de nuit (bases seulement : les fichiers déposés n'y sont pas).
- Mise en ligne : sur le VPS `~/plateforme/mettre-a-jour.sh <PROJET>` ; depuis le Mac, **je la lance moi-même** depuis le Mac, après accord : `bash ~/Code/IAPLATEFORME/mettre-a-jour-<projet>.sh`
  (le bouton ▶ de l'app ouvre les scripts dans Cursor au lieu de les lancer). Puis je vérifie la santé et je rends compte.
- `mettre-a-jour-plateforme.sh` redémarre PostgreSQL : toutes les applications coupent quelques secondes. À faire à un moment calme.
- Toucher au serveur = mettre à jour la documentation d'exploitation du projet (`docs/EXPLOITATION.md`).

## Applications et dépôts
| Nom affiché | Dépôt | Adresse | Mise à jour (Mac) |
| --- | --- | --- | --- |
| Master Data du réseau | `IAMDM` | `/` (racine, porte d'entrée) | `mettre-a-jour-iamdm.sh` |
| Qualité | `IAAFNOR` | `/afnor` | `mettre-a-jour-iaafnor.sh` |
| Implantation | `IAORL` | `/orl` | `mettre-a-jour-iaorl.sh` |
| Veille Echo | `IAECHO` | `/echo` | `mettre-a-jour-iaecho.sh` |
| État du serveur | `IAVPS` | `/etat` | `mettre-a-jour-iavps.sh` |
| Retours | `IARETOURS` | `/retours` | `mettre-a-jour-iaretours.sh` |
| Événements | `IAEvent` | `/evenements` | `mettre-a-jour-iaevent.sh` |
| Socle (Caddy, PostgreSQL, sauvegardes) | `IAPLATEFORME` | — | `mettre-a-jour-plateforme.sh` |
| Relations prescripteurs | `IAPRESC` | `/presc` | `mettre-a-jour-iapresc.sh` |

Code de chaque application dans IAMDM : `afnor` (Qualité), `presc` (Relations prescripteurs), `evenements` (Événements), `retours` (Retours), `iaorl` (Implantation), `iavps` (État du serveur), `echo` (Veille Echo).

Intranet : fait partie d'IAMDM (« Mes applications »), en ligne avec IAMDM.
Noms des conversations de Dan : « IAAP » = État du serveur (`IAVPS`, surveillance du VPS) ;
« IAAmel » = Retours (`IARETOURS`, demandes d'amélioration et tickets) ; « IAIntranet » = intranet d'IAMDM.

## Brancher une nouvelle application sur IAMDM
0. **Kit IAMDM** (18 décembre 2026) : la connexion et les appels à IAMDM ne s'écrivent pas dans l'application. Ils viennent du kit,
   source unique dans IAMDM `kit-iamdm/` (mode d'emploi : `kit-iamdm/README.md`), recopié dans `src/lib/iamdm/` par `diffuser-gabarit.sh`.
   L'application n'écrit que `src/lib/iamdm/application.ts` (code, nom, rôles, rôle « par centre »). Une copie modifiée à la main fait échouer la charte.
   Branchées : Qualité, Relations, Événements, Retours, Implantation, État du serveur. Echo (écrit autrement) garde sa porte.
1. IAPLATEFORME : route dans le `Caddyfile` (cookie `mdm_session` retiré), base dans `creer-bases.sh` et `ajouter-base-<code>.sh`,
   sauvegarde (`sauvegarde-bases.sh`, `sauvegarde.py`), `reconstruire.sh`, `deployeur.py` d'IAVPS, script `mettre-a-jour-<projet>.sh`.
2. IAMDM › Administration › Applications : nom, code, adresse `/<code>`, retour `/<code>/api/auth/retour`, rôles ;
   cocher « ne dépend pas des centres » si l'application n'a pas de rôle par centre. Le secret est généré là.
3. Le secret (`IAMDM_ENTREE_SECRET`) : Dan le colle lui-même dans le Terminal du VPS (saisie cachée). Je ne le vois jamais.
4. GitHub : ajouter le nouveau dépôt au jeton du VPS (sinon `git clone` répond 403).
5. Accès : IAMDM › Administration › Accès.

## Retours des utilisateurs
Bugs et demandes d'amélioration de toutes les applications : Retours (`/retours`). Dan les trie, puis « Copier pour Claude Code »
les donne rangées par application et dépôt. Après traitement, rappeler les numéros des demandes faites.

## Tenir ce fichier à jour
Tout changement d'adresse, de dépôt, de nom d'application ou de façon de mettre en ligne se reporte ici (`~/Code/IAPLATEFORME/consignes/IA-commun.md`, jamais dans une copie),
puis je relance `bash ~/Code/IAPLATEFORME/consignes/diffuser.sh` et je commite chaque dépôt touché.

<p align="center">
  <img src="docs/readme/banniere.png" alt="Ruruka, le carnet d'enquête magique de ta liste AniList" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Mxyuki/Ruruka/releases/latest"><strong>Télécharger Ruruka pour Windows</strong></a>
  &nbsp;·&nbsp;
  <a href="#installer">Installation</a>
  &nbsp;·&nbsp;
  <a href="#premiere-ouverture">Premier lancement</a>
</p>

Ruruka est une petite application Windows pour suivre tes anime et tes manga sur
[AniList](https://anilist.co), habillée comme le carnet d'enquête de Ruruka Moria
(*Meitantei Precure!*). Autocollants, washi tape, étoiles kira : ta liste devient une affaire
à résoudre.

Elle relie aussi ton dossier d'anime à AniList, lance les épisodes dans
son lecteur ou ton [mpv](https://mpv.io) et **coche l'épisode toute seule** quand tu arrives à 85 % (réglable).

<table>
  <tr>
    <td width="50%"><img src="docs/readme/fiche.png" alt="La fiche d'un anime"></td>
    <td width="50%"><img src="docs/readme/explorer.png" alt="La page Explorer"></td>
  </tr>
  <tr>
    <td align="center"><em>La fiche d'un anime : note, statut, listes perso</em></td>
    <td align="center"><em>Explorer : les cartes à collectionner de la saison</em></td>
  </tr>
</table>

## <img src="web/public/art/autocollants/loupe.png" width="30" align="top"> Ce que Ruruka sait faire

- **Ta liste AniList, en plus calme.** Accueil avec l'épisode du jour, tes enquêtes en cours,
  les sorties à venir et ce que regardent tes amis. « Prêts à regarder » liste les anime dont l'épisode
  suivant est téléchargé (en cours, à voir et en pause par défaut, au choix dans Réglages → Pages).
- **Ton dossier d'anime relié à AniList.** Chaque sous-dossier est reconnu tout seul (même les
  collections rangées par saison). Si Ruruka se trompe, tu corriges le lien en deux clics. Un
  épisode qui arrive dans le dossier apparaît sans recharger la page.
- **Lecteur Ruruka intégré.** Il lit les mêmes formats que mpv, avec une barre simple qui s'efface pendant
  l'épisode : temps restant, chapitres, sous-titres, audio, vitesse et décalages. Les sous-titres montent
  au-dessus de la barre quand elle s'affiche, et la molette sur « Sous-titres » ou « Audio » change de piste. Si tu préfères
  ton mpv et sa configuration, tu le choisis dans les réglages.
- **Le son et les sous-titres de chaque anime.** Avec le lecteur Ruruka, le volume et le sous-titre
  que tu choisis reviennent à l'épisode suivant du même anime. Le volume de départ des autres se
  règle dans **Réglages → Lecture**, et la molette sur le volume monte ou descend le son.
- **Capture d'un moment.** Le bouton appareil photo du lecteur (ou la touche `C`) fige l'image et ouvre
  l'atelier : tu recadres, tu gardes ou non les sous-titres, puis tu copies l'image ou tu l'enregistres
  en pleine résolution. L'onglet « Clip » découpe les dernières secondes (ou l'extrait de ton choix) dans
  le fichier d'origine, en qualité max ou assez léger pour Discord, en MP4 ou en WebM. Un aperçu montre l'extrait exact (cadrage et
  sous-titres compris) avant de l'enregistrer. Un moteur ffmpeg facultatif (case à l'installation, ou Réglages → Capture et clips) permet tes propres commandes
  enregistrées sous un nom, avec « Qualité max » et « Léger pour Discord » comme point de départ. Les deux options se coupent dans Réglages → Capture et clips.
- **Enchaîner les épisodes.** Dans les dernières secondes d'un épisode, le lecteur propose le suivant en un clic
  (après le dernier d'un enchaînement), et sa barre a des flèches vers l'épisode précédent et suivant de ton dossier.
  Le lecteur s'ouvre sur l'écran de Ruruka, sur un écran choisi, ou là où tu l'as fermé.
- **Lecture et progression automatique.** Arrivé à 85 % de l'épisode, ta liste se met à jour. Tu peux passer les génériques tant que tu as vraiment vu la moitié de l'épisode ; les deux seuils se règlent.
  Elle ne recule jamais : si tu revois un vieil épisode, ta progression ne bouge pas.
- **Ton épisode sur Discord.** Avec le lecteur Ruruka (ou ton propre mpv lancé par Ruruka), ton profil montre
  l'anime, l'épisode et le temps regardé, avec l'image de l'anime. Le bouton ouvre l'anime dans Ruruka pour tes
  amis qui l'ont, sur AniList pour les autres. Tu peux le couper dans les réglages. En option, Discord montre aussi
  ce que tu consultes dans Ruruka (la fiche d'un anime, un personnage, la chanson que tu écoutes) tant que la
  fenêtre est utilisée ; un épisode ou une séance passe toujours devant.
- **Vidéos des profils.** Elles ont un petit lecteur avec pause et volume. Dans les réglages, tu choisis si
  elles se lancent seules, avec ou sans le son, et à quel volume.
- **Invitations Discord.** Pendant une séance, invite un ami depuis le **+** du chat : il clique sur la carte
  et son Ruruka rejoint tout seul. Pendant l'épisode, le survol du badge Ruruka montre qui regarde avec toi.
- **Une seule fenêtre pour toute la soirée.** À la fin d'un épisode, le lecteur reste ouvert ; lance
  le suivant et il s'ouvre dans la même fenêtre, avec le même suivi. Pratique pour regarder entre
  amis en partage d'écran sur Discord.
- **Un petit avertissement** si tu lances l'épisode 20 alors que tu en es au 16. Ruruka te
  propose le 17, mais tu restes libre, ou d'enchaîner du 17 au 20 : chaque épisode fini laisse
  sa place au suivant dans mpv, sans rien toucher.
- **Boutons de recherche** sur chaque anime, chaque épisode manquant, chaque notification de
  sortie. Indique ton site de recherche dans **Réglages → Sites** ; sans site, les boutons
  restent cachés.
- **Tous les résultats dans Ruruka.** La recherche d'un anime ouvre un onglet qui lit toutes les pages du
  site et les range par langue : VOSTFR, multi-sous-titres, anglais. Les batchs passent d'abord, la meilleure
  qualité en haut, puis les épisodes sortis un par un, rassemblés en packs par équipe et par qualité, avec
  leur taille, leur date et leurs seeders. Tu envoies un fichier ou un pack entier à ton logiciel torrent ;
  avec qBittorrent, les épisodes d'un pack se rangent dans le dossier de l'anime, déjà relié à AniList.
  Tu peux écrire tes propres recherches, avec des balises comme `<ENName>`, dans **Réglages → Bibliothèque**.
- **L'épisode tout juste sorti à la une.** Un nouvel épisode annoncé par AniList dans les 12
  dernières heures prend la place de l'affaire du jour.
- **Un calendrier de tes sorties.** Le mois en cours et les suivants, avec les épisodes de ce que tu
  regardes et le premier épisode de tes « À voir ». Au-delà des dates d'AniList, Ruruka estime les
  suivantes (en pointillés), sans fin pour les séries longues comme Conan, et par paliers (12, 18, 50
  puis 100 épisodes) quand le nombre d'épisodes n'est pas annoncé. Masque un anime pour
  ne plus le voir, et ajoute tes propres événements, répétés tous les X jours si tu veux, avec un
  anime attaché, un rythme d'épisodes par séance et les amis de ton group watch.
- **Social** : l'activité de tes amis, les « j'aime » (survole le cœur pour voir qui a aimé), les
  réponses, la note à côté de chaque anime terminé, et qui te suit en retour. Modifie ou supprime
  tes propres messages avec « ⋯ », et cherche n'importe qui sur AniList depuis la page Amis.
- **Ta présentation, comme sur AniList.** Spoilers à cliquer, vidéos YouTube intégrées, blocs
  centrés : les profils s'affichent comme sur le site. Le bouton « Modifier » ouvre un éditeur
  avec aperçu en direct et un guide de toutes les balises.
- **Profil en direct.** Entoure un texte de `[watching]…[/watching]` et utilise `${anime}`,
  `${episode}`, `${time}`, `${duration}`… : pendant que tu regardes un épisode, ta présentation
  AniList se met à jour toute seule (toutes les 15 secondes), puis repasse au repos quand tu
  fermes mpv ou Ruruka.
- **La bande-son de chaque anime.** Sur la fiche d'un anime, déroule « La bande-son » : tous
  les openings, endings et chansons (grâce à [AnisongDB](https://anisongdb.com)), à écouter en MP3 ou
  à regarder en vidéo MQ / HQ sans quitter Ruruka, une fois le serveur des fichiers indiqué dans
  **Réglages → Sites**. Le volume de départ (75 % d'origine) se règle dans **Réglages → Pages**.
- **Lire tes manga dans Ruruka.** Indique un site de lecture compatible dans **Réglages → Sites** :
  sur la fiche d'un manga, le bouton « Chapitres » liste les chapitres
  dans ta langue, avec chaque équipe de traduction, et les ouvre dans un lecteur page par page
  (clic ou flèches). Arrivé à la dernière page, ta progression AniList (chapitre et tome) se met
  à jour toute seule.
- **Un anime au hasard.** Sur l'accueil, tire au sort ce que tu vas regarder : dans tes anime en
  cours, ta liste « À voir », tes pistes « Pour toi », ou parmi les 3 000 anime les mieux notés
  qui ne sont pas dans ta liste (jamais la suite d'un anime que tu n'as pas fini).
- **Pour toi.** Jusqu'à 100 anime que tu n'as pas commencés, choisis d'après les genres et les
  mots-clés que tu regardes et notes le mieux. La sélection se renouvelle chaque semaine, et un
  anime que tu commences en disparaît.
- **Personnes.** Cherche un personnage, un seiyuu ou un membre du staff. La page d'un seiyuu
  montre tous ses personnages, chacun une seule fois, triables par date, favoris ou nom. La page
  d'un personnage montre ses seiyuu (avec « Enfant », « Adulte »… quand AniList le précise) et le
  type de chaque œuvre où il apparaît.
- **Ta fiche, dans ton ordre.** Dans les réglages, choisis dans quel ordre s'affichent les
  sections d'un anime ou d'un manga (bouton « Réinitialiser » pour revenir à l'original).
- **Une recherche poussée.** Dans Explorer, combine plusieurs genres et mots-clés, exclus-en
  d'un clic, et règle pour chaque mot-clé son pourcentage minimum. Chaque carte affiche ton
  statut, et le filtre « Ma liste » ne garde que tes anime en cours, résolus, à voir… ou ceux
  que tu n'as pas encore. La recherche part après 3 secondes sans taper, ou tout de suite avec Entrée.
- **Trouver quoi regarder ensemble.** Dans Explorer, déroule « Séance entre amis » et ajoute les
  pseudos AniList de tes amis : seuls restent les anime qu'aucun d'eux n'a commencés (dans leurs
  « À voir » ou absents de leur liste, ou les cases que tu choisis).
- **Les listes des autres.** Depuis un profil, ouvre sa liste d'anime ou de manga, avec les
  mêmes onglets, filtres et tris que la tienne. Dans ta liste, les anime en diffusion passent
  en premier, et le filtre « Sortie » garde une saison ou une période (par exemple tes « À voir »
  sortis avant 2000).
- **Des dates faciles à écrire.** Les dates de début et de fin d'un anime s'écrivent case par case,
  dans l'ordre de ton choix (Jour / Mois / Année d'origine, à réorganiser dans **Réglages → Général**).
- **Le dossier d'un ami.** Depuis son profil, ses onglets **Social** (qui il suit, qui le suit,
  avec un filtre « en commun avec toi »), **Stats** (notes, années, genres, tags, studios,
  seiyuu…) et **Critiques**.
- **Comparer vos carnets.** Sur le profil d'un ami, « Comparer nos carnets » donne votre affinité,
  les genres et mots-clés que vous aimez tous les deux, tes coups de cœur à lui faire découvrir
  (et inversement) avec des filtres genres / mots-clés / note, et les anime que vous avez adorés
  tous les deux.
- **Partager une fiche.** Sur la page d'un anime, le bouton de partage dessine une jolie carte
  (jaquette, progression, ta note) à copier ou enregistrer en image.
- **Partager une page.** Clic droit n'importe où : « Copier le lien Ruruka » donne un lien qui ouvre
  la même page dans le Ruruka de ton ami, ou sur AniList s'il ne l'a pas. Une recherche d'Explorer
  garde ses filtres. Sur un anime, un manga ou un profil, tu peux aussi copier le lien AniList.
- **Séance entre amis.** Dans l'onglet « Séance », ouvre une séance et donne le code à tes
  amis, puis choisis comment ils regardent : ton partage d'écran sur Discord, leur propre fichier
  synchronisé avec le tien, ou un flux direct depuis ton PC, où chacun choisit ses sous-titres.
  Leur liste et leur profil en direct suivent. Rien à configurer, aucun port à ouvrir. Le flux passe
  directement entre vos PC : vos adresses IP se voient, et certaines connexions le bloquent.
  L'hôte peut aussi laisser un ami mettre en pause et avancer pour tout le monde, et lui ouvrir le
  flux d'avance, même avant de lancer l'épisode : son Ruruka s'y branche tout seul, sans demander.
  Au début d'un épisode, le lecteur attend que tout le monde ait chargé puis démarre pour tous, et il
  fait une pause si le flux d'un ami est à sec (appuie sur lecture pour ne pas attendre).
  Quand un ami arrive, clique sur la bulle de Mashutan pour aller à la séance (clic molette : nouvel onglet).
- **Tes group watch.** Choisis une liste perso AniList : chacun de ses anime devient un group watch.
  Note avec qui tu l'as vu (tes complices habituels d'abord, tes suivis, n'importe qui sur AniList
  si tu coches la case, ou un nom pour quelqu'un qui n'y est pas) : les noms s'écrivent au début de
  ta note AniList, ta note perso reste derrière. Pour
  chaque group watch : les notes et dates de chacun, le nombre de jours pour le finir, le dernier
  épisode vu, et un repère si un ami a oublié de mettre sa liste à jour. Choisis une personne pour
  voir votre fiche : group watch faits ensemble, épisodes et temps passés, accord de notes. Après une
  séance, Ruruka propose d'y noter les amis présents. Un ami a changé de pseudo, ou a enfin un
  compte AniList ? Mets-le à jour depuis sa fiche : toutes les notes suivent, avec le temps estimé
  et une barre de progression. « Croiser avec un ami » lit les notes d'un ami qui utilise aussi
  Ruruka et retrouve les anime où il t'a noté, avec les autres complices, pour compléter les tiennes.
  Quand tu tapes un pseudo, tes suivis sont proposés d'abord pour viser la bonne personne. Ruruka
  économise les requêtes AniList et, s'il atteint la limite, Mashutan affiche le temps d'attente.
- **Des onglets.** Clic molette sur un anime, un personnage ou un profil : il s'ouvre dans un nouvel
  onglet en haut, sans quitter la page où tu étais. Fais-les glisser pour les ranger. « Les autres » ferme tout sauf le premier, et
  Ctrl+Tab / Ctrl+W marchent aussi. Ctrl+clic ouvre toujours la page AniList.
- **Carnet de jour ou de nuit.** Thème clair, sombre, qui suit Windows, ou qui change selon
  l'heure (carnet de jour et carnet de nuit aux heures que tu choisis).
- **Des listes perso qui se rangent seules.** Donne une règle à une liste perso AniList (statut,
  diffusion, format, genres), ou pars des modèles : « Watching [Airing] », « Completed [TV] »… Quand tu finis un
  épisode, ou quand une diffusion commence ou se termine, Ruruka met l'anime dans la bonne liste. Elles peuvent
  même remplacer Watching, Planning et Completed sur ton profil AniList. La page « Rangement » montre ce qui n'est pas à sa
  place, à corriger un par un ou d'un coup. Tout se règle dans **Réglages → Listes perso**.
- **Listes perso à la main** : ajoute un anime à tes listes personnalisées depuis sa fiche, ou crées-en
  une nouvelle.
- **Discrète** : la croix range Ruruka près de l'horloge, et le suivi de l'épisode continue
  pendant que tu regardes. Ctrl+clic sur la croix quitte vraiment.

<a id="installer"></a>

## <img src="web/public/art/autocollants/etoile.png" width="30" align="top"> Enquête n°1 : installer Ruruka

1. Va dans les [**Releases**](https://github.com/Mxyuki/Ruruka/releases/latest) et télécharge
   `Ruruka-Setup-x.y.z.exe`.
2. Double-clique dessus, choisis où l'installer, et garde la case « Créer une icône sur le
   bureau ».
3. C'est tout. Ruruka s'ouvre à la fin de l'installation.

Il n'y a rien d'autre à installer : tout est déjà dans le fichier, et WebView2 est fourni avec
Windows 11.

> **Windows affiche « Windows a protégé votre ordinateur » ?**
> C'est normal pour une petite application qui n'a pas de certificat payant. Clique sur
> **Informations complémentaires**, puis sur **Exécuter quand même**.

<a id="premiere-ouverture"></a>

## <img src="web/public/art/autocollants/lune.png" width="30" align="top"> Enquête n°2 : la première ouverture

<img src="docs/readme/configuration.png" alt="L'écran de configuration" width="100%">

Ruruka te guide en trois étapes.

**I. Ton compte AniList.** AniList demande que chaque application ait son propre identifiant.
Ça prend deux minutes, une seule fois :

1. Ouvre [AniList → Settings → Developer](https://anilist.co/settings/developer) et clique sur
   **Create New Client**.
2. Nom : `Ruruka`. Redirect URL : `https://anilist.co/api/v2/oauth/pin`
3. Copie l'**ID** du client (un nombre), colle-le dans Ruruka et clique sur
   **Se connecter avec AniList**.

**II. Le lecteur vidéo.** Le lecteur Ruruka est prêt tout de suite. Pour utiliser ton
[mpv](https://mpv.io/installation/), choisis « Mon mpv » : il est trouvé tout seul (PATH, Scoop,
WinGet, Chocolatey, Program Files), sinon tu peux indiquer où se trouve `mpv.exe`.

**III. Ton dossier d'anime** (facultatif). Choisis le dossier qui contient tes anime, avec un
sous-dossier par série :

```
D:\Anime\
├── Sousou no Frieren\
│   ├── [SubsPlease] Sousou no Frieren - 01 (1080p).mkv
│   └── [SubsPlease] Sousou no Frieren - 02 (1080p).mkv
└── Mahou Shoujo Lyrical Nanoha Collection\
    ├── Season 1\
    └── Season 2\
```

## <img src="web/public/art/autocollants/coeur.png" width="30" align="top"> Questions fréquentes

<details>
<summary><strong>Où sont rangées mes données ?</strong></summary>

Uniquement sur ton ordinateur. Les réglages sont dans `%APPDATA%\Ruruka`. Ton jeton AniList y
est chiffré avec Windows (DPAPI) : il ne fonctionne que sur ta session. Ruruka ne parle qu'à
AniList, à AnisongDB pour la bande-son, à GitHub pour les mises à jour, et aux sites que tu as
toi-même indiqués dans **Réglages → Sites** (aucun par défaut).
</details>

<details>
<summary><strong>J'ai fermé Ruruka, mais il tourne encore ?</strong></summary>

Oui : la croix le range dans la zone de notification pour continuer à suivre l'épisode en
cours. Clic droit sur l'icône, puis **Quitter** pour le fermer vraiment. Tu peux changer ce
comportement dans **Réglages**, où tu peux aussi lancer Ruruka au démarrage de Windows : il
s'installe alors discrètement dans la zone de notification.
</details>

<details>
<summary><strong>Comment désinstaller Ruruka ?</strong></summary>

Paramètres Windows → Applications → Ruruka → Désinstaller. Pour tout effacer, supprime
aussi `%APPDATA%\Ruruka` et `%LOCALAPPDATA%\Ruruka`.
</details>

<details>
<summary><strong>L'épisode ne s'est pas coché tout seul.</strong></summary>

Ruruka compte le temps réellement regardé : sauter directement à la fin ne compte pas. Il faut
aussi que l'épisode soit lancé depuis Ruruka (pas en ouvrant le fichier à la main), pour qu'il
sache de quel anime il s'agit.
</details>

## <img src="web/public/art/autocollants/ruban.png" width="30" align="top"> Pour les développeurs

Il faut le SDK .NET 8 et Node 20 ou plus.

```powershell
cd web; npm install; npm run dev                    # terminal 1
$env:RURUKA_DEV_URL = "http://localhost:5173"
dotnet run --project src/Ruruka.Desktop              # terminal 2 (DevTools activés)

./scripts/build.ps1                                  # build rapide → dist/Ruruka.exe
./scripts/release.ps1                                # installateur → dist/Ruruka-Setup-x.y.z.exe
```

L'app est un hôte C# WinForms + WebView2 avec une interface Svelte 5.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) décrit les couches et où placer chaque
changement.

## <img src="web/public/art/autocollants/bonbon.png" width="30" align="top"> Crédits

Les illustrations de Ruruka utilisées dans l'application et dans ce README viennent de
[cette publication Danbooru](https://danbooru.donmai.us/posts/12428118). Merci à leur auteur·ice !

---

<sub>Projet de fan non officiel, sans lien avec Toei Animation ni AniList. Ruruka Moria et
*Meitantei Precure!* appartiennent à leurs ayants droit. Données fournies par
l'[API AniList](https://anilist.gitbook.io/anilist-apiv2-docs).</sub>

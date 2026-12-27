<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/banniere-sombre.png">
    <img src="docs/banniere-clair.png" alt="TimeNote : écrivez votre rendez-vous, il se range tout seul. Pour Windows et Linux, en français, sans internet et sans compte.">
  </picture>
</h1>

<p align="center">
  <a href="#écrire-et-cest-rangé">Ajout rapide</a> ·
  <a href="#la-semaine-le-mois-dun-coup-dœil">Vues</a> ·
  <a href="#les-horaires-de-travail-en-un-clic">Créneaux et heures</a> ·
  <a href="#envoyer-sa-semaine">Partage</a> ·
  <a href="#huit-thèmes">Thèmes</a> ·
  <a href="#installer">Installer</a>
</p>

## Écrire, et c'est rangé

« dentiste mardi 15h rappel 1h avant » : le jour, l'heure et le rappel sont compris tout seuls. Il reste à appuyer sur Entrée.

<p align="center"><img src="docs/ajout.gif" width="840" alt="La phrase « dentiste 5 janvier 10h rappel 1h avant » est tapée, puis le rendez-vous apparaît dans la semaine"></p>

## La semaine, le mois, d'un coup d'œil

Quatre vues : jour, semaine, mois et liste. Chaque partie de la vie a son agenda (Perso, Travail, Famille, Santé…) et sa couleur, parmi 24.

<p align="center"><img src="docs/mois.png" width="840" alt="Le mois de janvier 2027, avec les rendez-vous de cinq agendas de couleurs différentes"></p>

## Les horaires de travail en un clic

Les horaires qui reviennent s'enregistrent une fois, par exemple « Matin, 9 h à 13 h ». Ensuite, un clic les pose sur un jour.

L'agenda additionne les heures de la semaine et du mois. Avec un tarif horaire dans les réglages, il estime aussi la paie.

<p align="center"><img src="docs/heures.png" width="268" alt="Le volet des créneaux et le total d'heures, avec la paie estimée"></p>

## Envoyer sa semaine

En image, par mail ou par un lien qui s'ouvre sur un téléphone, sans rien installer. On choisit les agendas à montrer, et une case remplace les titres et les lieux par « Occupé ».

<p align="center"><img src="docs/partage.png" width="840" alt="La fenêtre de partage, et la même semaine ouverte par un lien sur un téléphone"></p>

## Huit thèmes

Clair, sombre, noir, océan, forêt, violet, rose ou sable. L'agenda peut aussi suivre le thème de l'ordinateur.

<p align="center"><img src="docs/themes.png" width="840" alt="La même semaine découpée en huit bandes, une par thème"></p>

## Et aussi

- **Rappels** : ils s'affichent même fenêtre fermée, tant que l'agenda tourne à côté de l'horloge.
- **Répétitions** : on modifie une seule date, les suivantes ou toute la série.
- **Tâches** : avec une date, ou dans la liste « À faire, sans date ».
- **Google, Outlook, iPhone** : import et export au format `.ics`.
- **Sauvegarde** : une par jour, automatique ; les 30 dernières sont gardées.
- **Nouveautés** : le bouton « MAJ », en haut à droite, liste ce qui a changé.

## Vos rendez-vous restent chez vous

Pas de compte, pas de publicité. Les rendez-vous sont enregistrés sur l'ordinateur, dans le dossier `Données`, à côté du programme (sous Linux, dans `~/.local/share/TimeNote`). Rien ne part sans vous : une semaine n'est partagée que si vous l'envoyez.

Avec le lien, la semaine est écrite dans le lien lui-même, sans être stockée en ligne. Toute personne qui a le lien peut donc la lire.

## Installer

### Windows

**[Télécharger TimeNote 1.1](https://github.com/NadianVEN/TimeNote/releases/download/v1.1.0/TimeNote-1.1.0-installation.exe)** (108 Mo, pour Windows 10 ou 11 en 64 bits)

Double-cliquez sur le fichier téléchargé et suivez les étapes. Il ne faut pas de compte administrateur, et vos rendez-vous restent en place si vous réinstallez ou désinstallez.

Sans installation : prenez le [fichier zip](https://github.com/NadianVEN/TimeNote/releases/download/v1.1.0/TimeNote-1.1.0-windows.zip) (146 Mo), clic droit puis « Extraire tout », et ouvrez `TimeNote`, `Application`, `TimeNote.exe`.

L'application n'est pas signée : Windows peut afficher « Windows a protégé votre ordinateur ». Pour l'ouvrir quand même, cliquez sur « Informations complémentaires », puis « Exécuter quand même ».

Vous aviez « Mon agenda 1.0 » ? C'est la même application, sous son nouveau nom. Quittez l'ancienne (clic droit sur l'icône près de l'horloge), puis copiez son dossier `Données` dans le dossier `TimeNote` (par défaut, dans votre dossier utilisateur), à côté d'`Application`, avant d'ouvrir la nouvelle.

### Linux

**[Télécharger TimeNote 1.1 pour Ubuntu, Debian ou Mint](https://github.com/NadianVEN/TimeNote/releases/download/v1.1.0/TimeNote-1.1.0-linux.deb)** (124 Mo, 64 bits)

Dans le dossier où se trouve le fichier téléchargé, ouvrez un terminal et tapez :

```
sudo apt install ./TimeNote-1.1.0-linux.deb
```

TimeNote apparaît ensuite avec les autres applications. Pour la retirer : `sudo apt remove timenote`. Vos rendez-vous restent en place.

Autre distribution (Fedora, Arch…) : prenez l'[archive](https://github.com/NadianVEN/TimeNote/releases/download/v1.1.0/TimeNote-1.1.0-linux.tar.gz) (124 Mo), extrayez-la et lancez `./timenote` dans son dossier, depuis un terminal. Sur Ubuntu, préférez le fichier `.deb` : le système y bloque l'archive.

### Depuis le code

Pour la fabriquer soi-même, avec [Node.js](https://nodejs.org) : `npm install`, puis `npm run build` pour Windows ou `npm run linux` pour Linux. Pour le programme d'installation Windows, ajoutez [Inno Setup 6](https://jrsoftware.org/isinfo.php), puis `npm run installeur`.

<details>
<summary><b>Pour les développeurs</b> : tests et organisation</summary>

### Tester

```
npm test
```

Les essais suivants ouvrent la vraie application sur des données inventées. `partage.mjs` demande de lancer `npm run page` avant.

```
node test/interface.mjs <dossier temporaire>
node test/creneaux.mjs <dossier temporaire>
node test/rappels.mjs <dossier temporaire>
node test/couleurs.mjs <dossier temporaire>
node test/partage.mjs <dossier temporaire>
```

### Organisation

| Dossier | Contenu |
|---|---|
| `main.js`, `preload.cjs` | Fenêtre, rappels, enregistrement des données |
| `src/` | Interface ; `src/lib/` contient les dates, les répétitions, l'import et le partage |
| `src/nouveautes.js` | Liste affichée par le bouton « MAJ » |
| `page/` | Page qui ouvre les liens de partage |
| `logo/` | Logo et pistes |
| `docs/` | Images de cette page |
| `scripts/` | Fabrication de l'application, de l'icône et de la page de partage |
| `test/` | Tests |

</details>

---

Police : [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), licence SIL OFL 1.1 (`src/fonts/LICENSE`).

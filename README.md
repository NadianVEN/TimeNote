<p align="center"><img src="logo/final/icone.png" width="96" alt=""></p>

# Mon agenda

Un agenda pour Windows, en français, qui fonctionne sans internet et sans compte. Les rendez-vous restent sur l'ordinateur.

![La semaine dans Mon agenda](docs/apercu.png)

## Ce qu'il fait

- **Ajout rapide** : écrire « dentiste mardi 15h rappel 1h avant » suffit à créer le rendez-vous.
- **Quatre vues** : jour, semaine, mois et liste, avec huit thèmes au choix (clair, sombre, noir, océan, forêt, violet, rose, sable) ou celui de Windows.
- **Agendas séparés** (Perso, Travail, Famille, Santé…), avec 24 couleurs au choix.
- **Créneaux** : les horaires habituels (« Boulot, 9 h à 14 h ») sont enregistrés une fois, puis posés sur un jour d'un clic.
- **Heures** : total de la semaine et du mois pour les agendas choisis, avec une paie estimée si un tarif horaire est indiqué dans les réglages.
- **Tâches** : avec une date, ou dans la liste « À faire, sans date ».
- **Répétitions** : modifier une seule date, les suivantes ou toute la série.
- **Partager une semaine** : en image (copiée ou enregistrée), par mail ou par un lien, avec tout ou seulement « Occupé ».
- **MAJ** : le bouton en haut à droite liste les nouveautés (à compléter dans `src/nouveautes.js`).
- **Rappels** : ils s'affichent même fenêtre fermée, tant que l'agenda tourne à côté de l'horloge.
- **Import et export** au format `.ics` (Google, Outlook, iPhone).
- **Sauvegarde automatique** chaque jour ; les 30 dernières sont gardées.

## Lancer le projet

Il faut Windows et [Node.js](https://nodejs.org).

```
npm install
npm start
```

## Fabriquer l'application

```
npm run build
```

Le résultat est dans `dist/Mon agenda-win32-x64`. Les rendez-vous sont enregistrés dans un dossier `Données`, créé à côté du dossier du programme.

## Tester

```
npm test
node test/interface.mjs <dossier temporaire>
node test/creneaux.mjs <dossier temporaire>
node test/rappels.mjs <dossier temporaire>
node test/couleurs.mjs <dossier temporaire>
```

Les trois derniers ouvrent la vraie application sur des données d'essai.

## Organisation

| Dossier | Contenu |
|---|---|
| `main.js`, `preload.cjs` | Fenêtre, rappels, enregistrement des données |
| `src/` | Interface ; `src/lib/` contient les dates, les répétitions et l'import |
| `logo/` | Logo et pistes |
| `docs/` | Image de cette page |
| `scripts/` | Fabrication de l'application et de l'icône |
| `test/` | Tests |

Police : [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), licence SIL OFL 1.1 (`src/fonts/LICENSE`).

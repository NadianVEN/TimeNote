/* Bouton « MAJ » : le numéro de version et les nouveautés, comme dans Panel. À chaque version : un bloc à ajouter en haut (numéro, date, nouveautés), et le même numéro dans package.json. */
import { h, icon } from './state.js';
import { dialog } from './editor.js';

export const NEWS = [
  ['1.2.1', '28 décembre 2026', [
    ['Thèmes de saison', 'Noël, Halloween et Automne, à choisir dans les réglages, chacun avec ses couleurs et son décor.'],
    ['Image en arrière-plan', "Une photo, un GIF animé ou une vidéo derrière l'agenda. Le fichier reste sur votre appareil."],
    ['Fonds animés', "La neige tombe, les chauves-souris passent, les feuilles volent. L'animation se coupe d'un clic, et le fond se règle plus ou moins visible."],
    ['Date écrite après l\'heure', '« Dentiste 15h 29/12 » est maintenant bien compris : le 29 décembre à 15 h.']
  ]],
  ['1.2', '27 décembre 2026', [
    ['Numéros de version', 'Cette fenêtre indique la version installée et range les nouveautés version par version.'],
    ['Mises à jour automatiques sur Android', "TimeNote cherche les nouvelles versions une fois par jour et les installe quand le téléphone est au repos, sans toucher à vos rendez-vous. À partir d'Android 12, tout se fait seul ; avant, un appui suffit."],
  ]],
  ['1.1', '26 décembre 2026', [
    ['TimeNote', "« Mon agenda » s'appelle maintenant TimeNote. Vos rendez-vous et vos réglages ne changent pas."],
    ['TimeNote sur téléphone', "Une application pour Android, avec les rappels, et une page à ajouter à l'écran d'accueil pour iPhone. Chaque appareil garde son propre agenda."],
    ['TimeNote sur Linux', 'Pour Ubuntu, Debian, Mint et les autres distributions.'],
  ]],
  ['1.0', '26 décembre 2026', [
    ['Première version', 'Agenda hors ligne, sans compte : vos rendez-vous restent sur votre appareil.'],
    ['Partager une semaine', "Le bouton à côté des réglages prépare la semaine choisie en image, en mail ou en lien, avec ou sans les détails."],
    ['Huit thèmes', 'Clair, sombre, noir, océan, forêt, violet, rose et sable, à choisir dans les réglages. Suivre le thème de l\'appareil reste possible.'],
    ['Créneaux en un clic', 'Enregistrez un horaire habituel dans le volet de gauche, puis cliquez sur les jours où le poser. Un second clic le retire.'],
    ["Total d'heures", "Les heures de la semaine et du mois s'affichent dans le volet. Chaque agenda peut être compté ou non."],
    ['Paie estimée', 'Indiquez votre tarif horaire dans les réglages pour voir une estimation du mois.'],
    ['24 couleurs', 'Plus de choix pour distinguer vos agendas.'],
    ['Bouton MAJ', "Les nouveautés de l'application, réunies dans cette fenêtre."],
  ]],
];

export const openNews = () => dialog('settings news', 'Mises à jour', close => [
  h('div', { class: 'sh' }, h('h2', {}, 'Mises à jour'), h('span', { class: 'note' }, 'Version ' + NEWS[0][0]), h('button', { type: 'button', class: 'ib', 'aria-label': 'Fermer', autofocus: true, onclick: () => close() }, icon('close'))),
  h('div', { class: 'ed-body' }, NEWS.map(([version, date, list]) => h('section', {}, h('div', {}, h('h3', {}, version), h('span', { class: 'note' }, date)), h('ul', {}, list.map(([name, text]) => h('li', {}, h('b', {}, name), h('p', {}, text)))))))]);

/* Bouton « MAJ » : ce qui a été ajouté à l'application, du plus récent au plus ancien. Une mise à jour = une ligne à ajouter en haut. */
import { h, icon } from './state.js';
import { fmtDay, toMs } from './lib/dates.js';
import { dialog } from './editor.js';

export const NEWS = [
  ['2026-12-27', [
    ['Mises à jour automatiques sur Android', "TimeNote cherche les nouvelles versions une fois par jour et les installe quand le téléphone est au repos, sans toucher à vos rendez-vous. À partir d'Android 12, tout se fait seul ; avant, un appui suffit."],
    ['TimeNote sur téléphone', "Une application pour Android, avec les rappels, et une page à ajouter à l'écran d'accueil pour iPhone. Chaque appareil garde son propre agenda."],
  ]],
  ['2026-12-26', [
    ['TimeNote 1.1', "« Mon agenda » s'appelle maintenant TimeNote. Vos rendez-vous et vos réglages ne changent pas."],
    ['Partager une semaine', "Le bouton à côté des réglages prépare la semaine choisie en image, en mail ou en lien, avec ou sans les détails."],
    ['Huit thèmes', 'Clair, sombre, noir, océan, forêt, violet, rose et sable, à choisir dans les réglages. Suivre le thème de l\'ordinateur reste possible.'],
    ['Bouton MAJ', "Les nouveautés de l'application, réunies dans cette fenêtre."],
    ['Créneaux en un clic', 'Enregistrez un horaire habituel dans le volet de gauche, puis cliquez sur les jours où le poser. Un second clic le retire.'],
    ["Total d'heures", "Les heures de la semaine et du mois s'affichent dans le volet. Chaque agenda peut être compté ou non."],
    ['Paie estimée', 'Indiquez votre tarif horaire dans les réglages pour voir une estimation du mois.'],
    ['24 couleurs', "Plus de choix pour distinguer vos agendas."],
    ['Nouveau logo', "« Le jour entouré », sur le Bureau et dans la barre des tâches."]]],
  ['2026-12-25', [["Création de l'application", 'Agenda hors ligne, sans compte : vos rendez-vous restent sur cet ordinateur.']]],
];

export const openNews = () => dialog('settings news', 'Mises à jour', close => [
  h('div', { class: 'sh' }, h('h2', {}, 'Mises à jour'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Fermer', autofocus: true, onclick: () => close() }, icon('close'))),
  h('div', { class: 'ed-body' }, NEWS.map(([day, list]) => h('section', {}, h('h3', {}, fmtDay(toMs(day))), h('ul', {}, list.map(([name, text]) => h('li', {}, h('b', {}, name), h('p', {}, text)))))))]);

// Affiche la semaine contenue dans le lien, après le « # ». Cette partie d'une adresse reste dans le navigateur : le site ne la reçoit pas.
import { cap, fmtDay, nowMs, startOfDay } from './lib/dates.js';
import { byDay, decodeWeek, weekTitle } from './lib/partage.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(Boolean)); return e; }; // du texte, jamais du HTML
async function show() {
  const week = await decodeWeek(location.hash.slice(1)), main = document.getElementById('main');
  if (!week) { document.title = 'Lien incomplet'; return main.replaceChildren(el('h1', '', 'Ce lien est incomplet'), el('p', '', 'Il a peut-être été coupé en route. Demandez à la personne de vous le renvoyer.')); }
  const title = weekTitle(week.from), today = startOfDay(nowMs()); document.title = title;
  main.replaceChildren(el('h1', '', title), el('div', 'week', ...byDay(week).map(d => el('section', d.day === today ? 'today' : '', el('h2', '', cap(fmtDay(d.day))),
    d.rows.length ? el('ul', '', ...d.rows.map(r => { const li = el('li', '', el('b', '', r.title), el('span', '', r.time), r.place && el('span', '', r.place)); li.style.setProperty('--c', r.color); return li; })) : el('p', '', 'Rien de prévu')))));
}
addEventListener('hashchange', show);
show();

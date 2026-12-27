import { nowMs, startOfDay } from './lib/dates.js';
import { clean } from './lib/model.js';

export const api = window.agenda;
export const S = { data: clean(await api.load()), ui: { view: 'week', cursor: startOfDay(nowMs()), query: '', listDays: 60 }, undo: [], redo: [], render() {} };
S.ui.view = S.data.settings.view;

// Tout élément est construit nœud par nœud : un texte saisi ou importé n'est jamais lu comme du code.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && !['list', 'form'].includes(k) && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false && k !== ''));
  return el;
}
const ICONS = {
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16 16l4.5 4.5', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18',
  menu: 'M4 6h16M4 12h16M4 18h16', gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7.5h14V12',
  check: 'M5 12.5l4.5 4.5L19 7.5', pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z', repeat: 'M5 11V9a3 3 0 0 1 3-3h11M16 3l3 3-3 3M19 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4'
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s;
}

let timer;
export function toast(text, action, fn, ms = 7000) {
  const box = document.getElementById('toast'); clearTimeout(timer);
  box.replaceChildren(h('span', {}, text), action && h('button', { type: 'button', onclick() { hide(); fn(); } }, action));
  const hide = () => { box.classList.remove('on'); box.replaceChildren(); };
  box.classList.add('on'); if (ms) timer = setTimeout(hide, ms);
}
export async function save() {
  try { await api.save(S.data); }
  catch { toast("L'enregistrement a échoué. Vérifiez qu'il reste de la place.", 'Réessayer', save, 0); }
}
const snap = () => ({ items: S.data.items, calendars: S.data.calendars, templates: S.data.templates });
export function commit(label, patch) {
  S.undo.push(snap()); if (S.undo.length > 100) S.undo.shift(); S.redo = [];
  S.data = { ...S.data, ...patch }; save(); S.render();
  if (label) toast(label, 'Annuler', undo);
}
export function undo() { const p = S.undo.pop(); if (!p) return toast('Rien à annuler'); S.redo.push(snap()); S.data = { ...S.data, ...p }; save(); S.render(); toast('Annulé', 'Rétablir', redo); }
export function redo() { const p = S.redo.pop(); if (!p) return toast('Rien à rétablir'); S.undo.push(snap()); S.data = { ...S.data, ...p }; save(); S.render(); toast('Rétabli'); }
export function setSetting(patch) { S.data = { ...S.data, settings: { ...S.data.settings, ...patch } }; save(); S.render(); }

export const calOf = it => S.data.calendars.find(c => c.id === it.cal) || S.data.calendars[0];
export const visible = () => { const off = new Set(S.data.calendars.filter(c => c.hidden).map(c => c.id)); return S.data.items.filter(i => !off.has(i.cal)); };

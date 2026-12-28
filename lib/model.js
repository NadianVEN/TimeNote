import { uid } from './recur.js';
import { toMs } from './dates.js';

// Trois rangées de huit : franches, claires, foncées. Une colonne = une famille de teinte.
export const COLORS = {
  bleu: '#2f5bd8', vert: '#1a7f53', corail: '#c93f30', ocre: '#93660a', violet: '#7b4bc4', turquoise: '#0a7a89', rose: '#c2417f', gris: '#5f6b80',
  ciel: '#5aa9f0', 'vert pomme': '#8cc152', orange: '#f08a35', jaune: '#f2c230', lavande: '#b39af0', menthe: '#4fd0bd', 'rose bonbon': '#f48fbf', 'gris clair': '#a9b3c4',
  marine: '#1f357f', sapin: '#1d4d2f', bordeaux: '#7d1f35', chocolat: '#5f3b20', prune: '#5a2468', 'pétrole': '#12505f', fuchsia: '#a8128f', anthracite: '#363d4b'
};
// Thèmes : [nom, base sombre, papier, fenêtre de rappel, décor de saison]. Toutes les couleurs sont dans style.css, sous le même nom.
export const THEMES = {
  light: ['Clair', false, '#ffffff', '#ffffff'], dark: ['Sombre', true, '#151922', '#1c212c'], noir: ['Noir', true, '#0a0a0a', '#121212'], ocean: ['Océan', true, '#0b2733', '#0f2f3d'],
  foret: ['Forêt', true, '#132419', '#182b20'], violet: ['Violet', true, '#201731', '#271c3a'], rose: ['Rose', false, '#ffffff', '#ffffff'], sable: ['Sable', false, '#fffaf1', '#fffaf1'],
  noel: ['Noël', true, '#2b1217', '#36191f', 'neige'], halloween: ['Halloween', true, '#18111f', '#231a2d', 'citrouilles'], automne: ['Automne', false, '#fff6e8', '#fffaf2', 'feuilles']
};
// Arrière-plans : « auto » suit le thème ; les trois décors sont dessinés dans fond.js ; « image » est le fichier choisi par l'utilisateur, rangé à part de l'agenda.
export const FONDS = { auto: 'Selon le thème', none: 'Aucun', neige: 'Neige', citrouilles: 'Citrouilles', feuilles: 'Feuilles', image: 'Mon image' };
export const DEFAULT = () => ({
  version: 1,
  items: [],
  calendars: [
    { id: 'perso', name: 'Perso', color: 'bleu', hidden: false },
    { id: 'travail', name: 'Travail', color: 'ocre', hidden: false, hours: true },
    { id: 'famille', name: 'Famille', color: 'vert', hidden: false },
    { id: 'sante', name: 'Santé', color: 'corail', hidden: false }
  ],
  templates: [],
  settings: { theme: 'auto', reminder: 10, duration: 60, holidays: true, view: 'week', tasks: true, side: true, sound: true, askedAutostart: false, rate: 0, fond: 'auto', fondVu: 2, fondAnime: true }
});

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const D = /^\d{4}-\d{2}-\d{2}$/, DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, T = /^([01]\d|2[0-3]):[0-5]\d$/;
const okDate = (v, re) => typeof v === 'string' && re.test(v) && Number.isFinite(toMs(v));
const dates = a => Array.isArray(a) ? [...new Set(a.filter(x => okDate(x, D)))] : [];
const int = (v, lo, hi, def) => Number.isInteger(v) && v >= lo && v <= hi ? v : def;

function cleanRule(r) {
  if (!r || !['day', 'week', 'month', 'year'].includes(r.freq)) return null;
  const o = { freq: r.freq, interval: int(r.interval, 1, 999, 1) };
  if (r.freq === 'week' && Array.isArray(r.days)) { const d = [...new Set(r.days.filter(x => int(x, 0, 6, -1) >= 0))].sort(); if (d.length) o.days = d; }
  if (r.freq === 'month' && r.mode === 'pos') o.mode = 'pos';
  if (r.freq === 'month' && int(r.dom, 1, 31, 0)) o.dom = r.dom;
  if (okDate(r.until, D)) o.until = r.until;
  return o;
}
export function cleanItem(i, cals) {
  if (!i || typeof i !== 'object') return null;
  const type = i.type === 'task' ? 'task' : 'event', allDay = !!i.allDay, re = allDay ? D : DT;
  let start = okDate(i.start, re) ? i.start : null, end = okDate(i.end, re) ? i.end : start;
  if (!start) { if (type === 'event') return null; end = null; }
  if (start && end < start) end = start;
  const o = {
    id: str(i.id, 80) || uid(), type, title: str(i.title, 500) || 'Sans titre', start, end, allDay: start ? allDay : true,
    cal: cals.some(c => c.id === i.cal) ? i.cal : cals[0].id, place: str(i.place, 500), notes: str(i.notes, 20000),
    reminders: Array.isArray(i.reminders) ? [...new Set(i.reminders.filter(x => int(x, 0, 525600, -1) >= 0))].slice(0, 6).sort((a, b) => a - b) : [],
    rrule: start ? cleanRule(i.rrule) : null, exdates: dates(i.exdates), doneDates: dates(i.doneDates), done: !!i.done
  };
  if (i.uid) o.uid = str(i.uid, 500);
  return o;
}
// Remet n'importe quelle entrée (fichier abîmé, sauvegarde, import) dans une forme sûre.
export function clean(raw) {
  const def = DEFAULT();
  if (!raw || typeof raw !== 'object') return def;
  let calendars = (Array.isArray(raw.calendars) ? raw.calendars : []).filter(c => c && typeof c.id === 'string' && c.id)
    .map(c => ({ id: str(c.id, 80), name: str(c.name, 60) || 'Agenda', color: COLORS[c.color] ? c.color : 'bleu', hidden: !!c.hidden, hours: c.hours === undefined ? c.id === 'travail' : !!c.hours }));
  if (!calendars.length) calendars = def.calendars;
  const s = raw.settings || {};
  const seen = new Set(), ids = new Set();
  const items = (Array.isArray(raw.items) ? raw.items : []).map(i => cleanItem(i, calendars)).filter(i => i && !seen.has(i.id) && seen.add(i.id));
  const templates = (Array.isArray(raw.templates) ? raw.templates : []).filter(t => t && typeof t.id === 'string' && t.id && T.test(t.from) && T.test(t.to) && t.from !== t.to && !ids.has(t.id) && ids.add(t.id))
    .map(t => ({ id: str(t.id, 80), title: str(t.title, 200) || 'Créneau', from: t.from, to: t.to, place: str(t.place, 500), cal: calendars.some(c => c.id === t.cal) ? t.cal : calendars[0].id }));
  return {
    version: 1, items, calendars, templates,
    settings: {
      theme: Object.hasOwn(THEMES, s.theme) ? s.theme : 'auto',
      reminder: s.reminder === null ? null : int(s.reminder, 0, 525600, 10), duration: int(s.duration, 15, 480, 60),
      holidays: s.holidays !== false, view: ['day', 'week', 'month', 'list'].includes(s.view) ? s.view : 'week',
      tasks: s.tasks !== false, side: s.side !== false, sound: s.sound !== false, askedAutostart: !!s.askedAutostart, rate: Number.isFinite(s.rate) && s.rate > 0 && s.rate < 10000 ? Math.round(s.rate * 100) / 100 : 0,
      fond: Object.hasOwn(FONDS, s.fond) ? s.fond : 'auto', fondVu: int(s.fondVu, 1, 3, 2), fondAnime: s.fondAnime !== false
    }
  };
}

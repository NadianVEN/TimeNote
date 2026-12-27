// Créneaux : des horaires habituels, posés sur un jour d'un clic. Et le total des heures.
import { S, h, icon, commit, calOf, toast } from './state.js';
import { DAY, MOIS, ymd, startOfDay, startOfWeek, startOfMonth, addMonths, nowMs, fmtTime, fmtDay, cap } from './lib/dates.js';
import { uid, expand } from './lib/recur.js';
import { shiftSpan, worked, fmtHours } from './lib/shifts.js';
import { COLORS } from './lib/model.js';
import { addItem, blank, dialog } from './editor.js';
import { preview } from './views.js';

const $ = id => document.getElementById(id), hours = t => `${t.from} à ${t.to}`;
const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const current = () => S.data.templates.find(t => t.id === S.ui.stamp);

/* ---------- Poser ---------- */
export function stopStamp() { if (!S.ui.stamp) return false; S.ui.stamp = null; preview(null); S.render(); return true; }
function startStamp(t) {
  if (S.ui.stamp === t.id) return stopStamp();
  S.ui.stamp = t.id; S.ui.query = ''; $('search').value = ''; if (S.ui.view === 'list') S.ui.view = 'week';
  document.body.classList.remove('sideopen'); S.render();
  const sc = document.querySelector('.tg-scroll'), y = (shiftSpan(t, 0)[0] / 3600000) * 52;
  if (sc && (y < sc.scrollTop || y > sc.scrollTop + sc.clientHeight - 200)) sc.scrollTop = Math.max(0, y - 52);
}
function put(t, day) {
  const [s, e] = shiftSpan(t, day), cal = calOf(t).id, i = { ...blank(s, e, false), title: t.title, place: t.place, cal };
  const same = o => o.type === 'event' && !o.allDay && o.title === i.title && o.cal === cal, near = fmtDay(day, { today: nowMs() });
  const old = S.data.items.find(o => !o.rrule && same(o) && o.start === i.start && o.end === i.end);
  if (old) return commit(`« ${t.title} » retiré : ${near}`, { items: S.data.items.filter(o => o !== old) });
  if (expand(S.data.items.filter(o => o.rrule && same(o)), s, e).some(o => o.start === s && o.end === e)) return toast(`« ${t.title} » est déjà prévu ${near}, par une répétition.`);
  addItem(i, `« ${t.title} » : ${near}, ${fmtTime(s)} à ${fmtTime(e)}`);
}
// Pendant la pose, un clic dans l'agenda vise un jour et rien d'autre.
const dayAt = e => { const n = (e.clientX || e.clientY ? document.elementsFromPoint(e.clientX, e.clientY) : []).find(x => x.dataset?.day && $('main').contains(x)) || e.target.closest?.('[data-day]'); return n ? +n.dataset.day : null; };
$('main').addEventListener('pointerdown', e => { if (current() && dayAt(e) != null) e.stopPropagation(); }, true);
$('main').addEventListener('click', e => { const t = current(), d = t && dayAt(e); if (!t || d == null) return; e.stopPropagation(); e.preventDefault(); put(t, d); }, true);
$('main').addEventListener('pointermove', e => { const t = current(); if (!t) return; const d = dayAt(e); if (d == null) return preview(null); const [s, x] = shiftSpan(t, d); preview(S.ui.view === 'month' ? { zone: 'month', s: d, e: d + DAY } : { zone: 'grid', s, e: x }); });
$('main').addEventListener('pointerleave', () => current() && preview(null));

/* ---------- Affichage ---------- */
export function renderShifts() {
  if (S.ui.stamp && (!current() || S.ui.query || S.ui.view === 'list')) S.ui.stamp = null;
  const t = current(), bar = $('stamp'); document.body.classList.toggle('stamping', !!t); bar.hidden = !t;
  bar.replaceChildren(...(t ? [h('p', {}, h('b', {}, `${window.agenda.phone ? 'Touchez' : 'Cliquez sur'} les jours où poser « ${t.title} » (${hours(t)}). `), window.agenda.phone ? 'Une seconde fois, il est retiré.' : 'Un second clic le retire.'), h('button', { type: 'button', class: 'btn primary', onclick: stopStamp }, 'Terminé')] : []));
  const list = S.data.templates;
  $('shifts').replaceChildren(...list.map(x => h('li', { style: { '--c': COLORS[calOf(x).color] } },
    h('button', { type: 'button', class: 'shift', 'aria-pressed': String(x === t), title: 'Poser ce créneau dans l\'agenda', onclick: () => startStamp(x) }, h('i', { class: 'dot' }), h('span', {}, x.title, h('small', {}, hours(x)))),
    h('button', { type: 'button', class: 'ib', 'aria-label': `Modifier le créneau ${x.title}, ${hours(x)}`, title: 'Modifier', onclick: () => editShift(x) }, icon('pen')))));
  if (!list.length) $('shifts').append(h('li', {}, h('p', { class: 'note' }, 'Enregistrez vos horaires habituels, puis posez-les sur un jour d\'un clic.')));
  const cals = S.data.calendars.filter(c => c.hours), c = S.ui.cursor, w = startOfWeek(c), m = startOfMonth(c), sum = (a, b) => fmtHours(worked(S.data.items, S.data.calendars, a, b));
  const rate = S.data.settings.rate; $('hours').hidden = !cals.length;
  $('sums').replaceChildren(h('dt', {}, startOfWeek(nowMs()) === w ? 'Cette semaine' : `Semaine du ${fmtDay(w).split(' ').slice(1).join(' ')}`), h('dd', {}, sum(w, w + 7 * DAY)),
    h('dt', {}, `${cap(MOIS[ymd(m)[1]])} ${ymd(m)[0]}`), h('dd', {}, sum(m, addMonths(m, 1))),
    ...(rate ? [h('dt', {}, 'Paie estimée du mois'), h('dd', {}, euro.format(worked(S.data.items, S.data.calendars, m, addMonths(m, 1)) / 60 * rate))] : []));
  $('sumsof').textContent = `Heures prévues dans ${cals.map(x => x.name).join(', ')}`;
}

/* ---------- Créer, modifier ---------- */
function editShift(old) {
  const cals = S.data.calendars, d = { ...(old || { id: uid(), title: '', from: '09:00', to: '17:00', place: '', cal: (cals.find(c => c.hours) || cals[0]).id }) }; d.cal = calOf(d).id;
  const head = old ? 'Modifier le créneau' : 'Nouveau créneau';
  return dialog('small', head, close => {
    const name = h('input', { type: 'text', value: d.title, maxLength: 200, 'aria-label': 'Nom', placeholder: 'Nom, par exemple Boulot', required: true, autofocus: true }), place = h('input', { type: 'text', value: d.place, maxLength: 500, 'aria-label': 'Lieu', placeholder: 'Lieu, si besoin' });
    const from = h('input', { type: 'time', value: d.from, 'aria-label': 'Heure de début', required: true }), to = h('input', { type: 'time', value: d.to, 'aria-label': 'Heure de fin', required: true }), len = h('span', { class: 'note' });
    const draw = () => { const ok = from.value && to.value, [s, e] = ok ? shiftSpan({ from: from.value, to: to.value }, 0) : [0, 0]; to.setCustomValidity(ok && from.value === to.value ? 'La fin doit être différente du début.' : ''); len.textContent = ok && from.value !== to.value ? fmtHours((e - s) / 60000) + (e >= DAY && to.value !== '00:00' ? ', finit le lendemain' : '') : ''; };
    from.oninput = to.oninput = draw; draw();
    const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Agenda' }, cals.map(c => h('button', { type: 'button', class: 'chip cal', role: 'radio', 'aria-checked': String(c.id === d.cal), 'data-id': c.id, style: { '--c': COLORS[c.color] }, onclick() { d.cal = c.id; for (const b of chips.children) b.setAttribute('aria-checked', String(b.dataset.id === d.cal)); } }, h('i', { class: 'dot' }), c.name)));
    return h('form', { class: 'stack', onsubmit(e) {
      e.preventDefault(); const t = { ...d, title: name.value.trim() || 'Créneau', from: from.value, to: to.value, place: place.value.trim() }; close(true);
      commit(old ? 'Créneau modifié' : `Créneau « ${t.title} » créé`, { templates: old ? S.data.templates.map(x => x.id === t.id ? t : x) : [...S.data.templates, t] });
    } }, h('h2', {}, head), name, h('div', { class: 'when-row' }, from, h('span', { class: 'to' }, 'à'), to, len), chips, place,
      old && h('p', { class: 'note' }, 'Les jours déjà posés ne changent pas.'),
      h('div', { class: 'foot' }, old && h('button', { type: 'button', class: 'btn quiet danger-text', onclick() { close(); commit(`Créneau « ${old.title} » supprimé`, { templates: S.data.templates.filter(x => x.id !== old.id) }); } }, 'Supprimer'),
        h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn', onclick: () => close() }, 'Annuler'), h('button', { type: 'submit', class: 'btn primary' }, old ? 'Enregistrer' : 'Créer')));
  });
}
$('addshift').append(icon('plus')); $('addshift').onclick = () => editShift();

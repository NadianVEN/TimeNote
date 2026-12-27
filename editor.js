import { S, h, icon, commit, toast } from './state.js';
import { DAY, HOUR, MIN, JOURS, toMs, toDay, toStr, startOfDay, weekday, ymd, nowMs, fmtTime, fmtDay, fmtDuration, cap } from './lib/dates.js';
import { uid, span, setSpan, editOccurrence, removeOccurrence, describeRule, describeReminder, weekPos, occurrences, triggerBase, alignStart } from './lib/recur.js';
import { COLORS } from './lib/model.js';

const lastCal = () => { const c = S.data.calendars; return (c.find(x => x.id === S.ui.lastCal && !x.hidden) || c.find(x => !x.hidden) || c[0]).id; };
export const blank = (s, e, allDay, type = 'event') => ({
  type, title: '', ...(s == null ? { start: null, end: null, allDay: true } : setSpan({}, s, e, allDay)), cal: lastCal(), place: '', notes: '',
  reminders: s == null || allDay || S.data.settings.reminder == null ? [] : [S.data.settings.reminder], rrule: null, exdates: [], doneDates: [], done: false
});
// Un rappel déjà dépassé au moment de l'ajout ne sonnerait jamais : on ajoute « à l'heure pile ».
export function ensureReminder(it) {
  if (!it.start || !it.reminders.length || it.rrule) return it;
  const now = nowMs(), [start] = span(it), base = triggerBase({ item: it, start });
  return base > now && it.reminders.every(r => base - r * MIN <= now) ? { ...it, reminders: [...new Set([0, ...it.reminders])] } : it;
}
export function addItem(it, label) {
  const item = ensureReminder(alignStart({ exdates: [], doneDates: [], done: false, ...it, id: uid(), title: it.title.trim() || 'Sans titre' }));
  S.ui.lastCal = item.cal;
  if (S.data.calendars.find(c => c.id === item.cal)?.hidden) S.data = { ...S.data, calendars: S.data.calendars.map(c => c.id === item.cal ? { ...c, hidden: false } : c) };
  commit(label || `« ${item.title} » ajouté`, { items: [...S.data.items, item] });
  return item;
}

export function dialog(cls, title, build) {
  const d = h('dialog', { class: cls, 'aria-label': title }); let result = null;
  const close = v => { result = v ?? null; d.close(); };
  d.append(...[build(close, d)].flat().filter(Boolean)); document.body.append(d);
  d.addEventListener('pointerdown', e => { d._out = e.target === d; });
  d.addEventListener('click', e => { if (e.target === d && d._out) d.close(); });
  d.showModal();
  return new Promise(r => d.addEventListener('close', () => { d.remove(); r(result); }));
}
export const askScope = (title, verb) => dialog('small', title, close => [h('h2', {}, title), h('div', { class: 'stack' },
  h('button', { type: 'button', class: 'btn', autofocus: true, onclick: () => close('one') }, `${verb} cette fois seulement`),
  h('button', { type: 'button', class: 'btn', onclick: () => close('next') }, `${verb} celle-ci et les suivantes`),
  h('button', { type: 'button', class: 'btn', onclick: () => close('all') }, `${verb} toute la série`),
  h('button', { type: 'button', class: 'btn quiet', onclick: () => close(null) }, 'Annuler'))]);
export const confirmBox = (title, text, yes, danger) => dialog('small', title, close => [h('h2', {}, title), h('p', {}, text), h('div', { class: 'foot' }, h('span', { class: 'grow' }),
  h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Annuler'), h('button', { type: 'button', class: 'btn ' + (danger ? 'danger' : 'primary'), autofocus: true, onclick: () => close(true) }, yes))]);

const field = (label, ...c) => h('div', { class: 'field' }, h('span', { class: 'lab' }, label), h('div', { class: 'ctl' }, ...c));

export async function openEditor(occ, draft) {
  const old = occ?.item, isNew = !old;
  let d = draft || (old.start ? setSpan(old, occ.start, occ.end, old.allDay) : { ...old });
  d = structuredClone(d);
  const before = JSON.stringify(d); let outcome = null;
  const inp = (props) => h('input', props);

  await dialog('editor', isNew ? 'Nouvel élément' : 'Modifier', (close, dlg) => {
    const title = inp({ class: 'title', type: 'text', value: d.title, placeholder: 'Titre', 'aria-label': 'Titre', maxLength: 500, autofocus: true, oninput() { d.title = title.value; } });
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Type' }, [['event', 'Événement'], ['task', 'Tâche']].map(([k, t]) => h('button', { type: 'button', 'data-k': k, onclick() { d.type = k; if (k === 'event' && !d.start) setWhen(true); draw(); } }, t)));
    const allDay = inp({ type: 'checkbox', onchange() { const [s, e] = span(d); d = allDay.checked ? { ...setSpan(d, startOfDay(s), Math.max(startOfDay(s) + DAY, Math.ceil(e / DAY) * DAY), true), reminders: d.reminders.length ? [0] : [] }
      : { ...setSpan(d, s + 9 * HOUR, s + 9 * HOUR + S.data.settings.duration * MIN + (e - s - DAY), false), reminders: S.data.settings.reminder == null ? [] : [S.data.settings.reminder] }; draw(); } });
    const nodate = inp({ type: 'checkbox', onchange() { setWhen(!nodate.checked); draw(); } });
    const setWhen = on => { if (on) { const now = nowMs(); d = { ...setSpan(d, startOfDay(now), startOfDay(now) + DAY, true) }; } else d = { ...d, start: null, end: null, allDay: true, rrule: null, reminders: [] }; };
    const sd = inp({ type: 'date', 'aria-label': 'Date de début', max: '9999-12-31' }), st = inp({ type: 'time', 'aria-label': 'Heure de début' }), ed = inp({ type: 'date', 'aria-label': 'Date de fin', max: '9999-12-31' }), et = inp({ type: 'time', 'aria-label': 'Heure de fin' });
    const len = h('span', { class: 'note' });
    const readStart = () => { if (!sd.value || (!d.allDay && !st.value)) return; const [s, e] = span(d), n = toMs(sd.value + (d.allDay ? '' : 'T' + st.value)); if (!Number.isFinite(n) || n < 0) return;
      if (d.rrule?.days?.length === 1 && d.rrule.days[0] === weekday(s)) d.rrule.days = [weekday(n)]; if (d.rrule) delete d.rrule.dom; d = setSpan(d, n, n + (e - s), d.allDay); draw(); };
    const readEnd = byTime => { if (!ed.value || (!d.allDay && !et.value)) return; const [s] = span(d); let n = toMs(ed.value + (d.allDay ? '' : 'T' + et.value)) + (d.allDay ? DAY : 0); if (!Number.isFinite(n)) return;
      if (n < s || (n === s && d.type === 'event')) { if (byTime) { n = startOfDay(s) + (n - startOfDay(n)); if (n <= s) n += DAY; } else n = d.allDay ? s + DAY : s + S.data.settings.duration * MIN; }
      else if (byTime && n - DAY > s && n - s > DAY && toMs(ed.value) === startOfDay(s) + DAY) n -= DAY;
      d = setSpan(d, s, n, d.allDay); draw(); };
    // « change » et non « input » : on ne corrige pas pendant la frappe
    sd.onchange = st.onchange = readStart; ed.onchange = () => readEnd(false); et.onchange = () => readEnd(true);

    const when = h('div', { class: 'when-row' }, sd, st, h('span', { class: 'to' }, 'à'), ed, et);
    const cals = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Agenda' });
    const rep = h('div', { class: 'rep-box' }), rem = h('div', { class: 'chips' });
    const repField = field('Répéter', rep), remField = field('Rappel', rem);
    const place = inp({ type: 'text', value: d.place, 'aria-label': 'Lieu', maxLength: 500, oninput() { d.place = place.value; } });
    const notes = h('textarea', { value: d.notes, rows: 3, 'aria-label': 'Notes', maxLength: 20000, oninput() { d.notes = notes.value; } });
    const allLab = h('label', { class: 'tick' }, allDay, 'Toute la journée'), noLab = h('label', { class: 'tick' }, nodate, 'Sans date');

    function drawRepeat() {
      const r = d.rrule, [s] = span(d);
      const freq = h('select', { 'aria-label': 'Répétition', onchange() { const f = freq.value; d.rrule = f ? { freq: f, interval: 1, ...(f === 'week' ? { days: [weekday(s)] } : {}) } : null; draw(); } },
        [['', 'Jamais'], ['day', 'Tous les jours'], ['week', 'Toutes les semaines'], ['month', 'Tous les mois'], ['year', 'Tous les ans']].map(([v, t]) => h('option', { value: v, selected: (r?.freq || '') === v }, t)));
      const parts = [freq];
      if (r) {
        const unit = { day: 'jour', week: 'semaine', month: 'mois', year: 'an' }[r.freq] + (r.interval > 1 && r.freq !== 'month' ? 's' : '');
        const n = inp({ type: 'number', min: 1, max: 99, value: r.interval, class: 'num', 'aria-label': 'Intervalle', onchange() { r.interval = Math.min(99, Math.max(1, parseInt(n.value) || 1)); draw(); } });
        if (r.freq === 'week') parts.push(h('div', { class: 'days', role: 'group', 'aria-label': 'Jours' }, JOURS.map((j, i) => h('button', { type: 'button', 'aria-label': j, 'aria-pressed': String(r.days.includes(i)), onclick() { const l = r.days.includes(i) ? r.days.filter(x => x !== i) : [...r.days, i].sort(); if (l.length) r.days = l; draw(); } }, cap(j.slice(0, 2))))));
        if (r.freq === 'month') { const p = weekPos(s), dom = r.dom || ymd(s)[2], m = h('select', { 'aria-label': 'Jour du mois', onchange() { if (m.value) r.mode = 'pos'; else delete r.mode; draw(); } }, h('option', { value: '', selected: !r.mode }, `le ${dom === 1 ? '1er' : dom}`), h('option', { value: 'pos', selected: r.mode === 'pos' }, `le ${p === -1 ? 'dernier' : ['1er', '2e', '3e', '4e'][p - 1]} ${JOURS[weekday(s)]}`)); parts.push(m); }
        const u = inp({ type: 'date', value: r.until || '', 'aria-label': 'Dernière date', max: '9999-12-31', onchange() { if (u.value) r.until = u.value < d.start.slice(0, 10) ? d.start.slice(0, 10) : u.value; else delete r.until; draw(); } });
        parts.push(h('div', { class: 'inline' }, r.freq === 'week' ? 'une fois toutes les' : 'une fois tous les', n, unit), h('div', { class: 'inline' }, "jusqu'au", u, h('span', { class: 'note' }, r.until ? '' : 'vide : sans fin')), h('p', { class: 'note' }, cap(describeRule(r, s))));
      }
      rep.replaceChildren(...parts);
    }
    function draw() {
      const focus = document.activeElement?.getAttribute?.('aria-label'), task = d.type === 'task', dated = !!d.start;
      for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.k === d.type));
      allDay.checked = d.allDay; nodate.checked = !dated; noLab.hidden = !task; allLab.hidden = when.hidden = repField.hidden = remField.hidden = !dated; len.textContent = '';
      if (dated) {
        const [s, e] = span(d); sd.value = toDay(s); ed.value = d.allDay ? d.end : toDay(e); st.hidden = et.hidden = d.allDay; if (!d.allDay) { st.value = fmtTime(s); et.value = fmtTime(e); }
        const days = (startOfDay(e) - startOfDay(s)) / DAY; len.textContent = d.allDay ? (e - s > DAY ? fmtDuration((e - s) / MIN) : '') : fmtDuration((e - s) / MIN) + (days === 1 && e - s < DAY && e > startOfDay(e) ? ', se termine le lendemain' : '');
        drawRepeat();
        const opts = [...new Set([...(d.allDay ? [0, 1440, 2880, 10080] : [0, 5, 10, 30, 60, 120, 1440]), ...d.reminders])].sort((a, b) => a - b);
        rem.replaceChildren(...opts.map(m => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(d.reminders.includes(m)), 'aria-label': `Rappel ${describeReminder(m, d.allDay)}`, onclick() { d.reminders = d.reminders.includes(m) ? d.reminders.filter(x => x !== m) : [...d.reminders, m].sort((a, b) => a - b); draw(); } }, describeReminder(m, d.allDay))));
      }
      cals.replaceChildren(...S.data.calendars.map(c => h('button', { type: 'button', class: 'chip cal', role: 'radio', 'aria-checked': String(c.id === d.cal), 'aria-label': `Agenda ${c.name}`, style: { '--c': COLORS[c.color] }, onclick() { d.cal = c.id; draw(); } }, h('i', { class: 'dot' }), c.name)));
      if (focus && !dlg.contains(document.activeElement)) dlg.querySelector(`[aria-label="${CSS.escape(focus)}"]`)?.focus();
    }
    draw();
    return h('form', { method: 'dialog', onsubmit(e) { e.preventDefault(); outcome = 'save'; document.activeElement?.blur(); close(); } },
      h('div', { class: 'ed-top' }, title, seg),
      h('div', { class: 'ed-body' },
        field('Quand', when, h('div', { class: 'inline' }, allLab, noLab, len)), field('Agenda', cals), repField, remField, field('Lieu', place), field('Notes', notes)),
      h('div', { class: 'foot' },
        !isNew && h('button', { type: 'button', class: 'btn quiet danger-text', onclick() { outcome = 'delete'; close(); } }, 'Supprimer'),
        !isNew && h('button', { type: 'button', class: 'btn quiet', onclick() { outcome = 'copy'; close(); } }, 'Dupliquer'),
        h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn', onclick: () => close() }, 'Annuler'), h('button', { type: 'submit', class: 'btn primary' }, isNew ? 'Ajouter' : 'Enregistrer')));
  });

  const changed = JSON.stringify(d) !== before;
  if (outcome === 'save') {
    d.title = d.title.trim() || 'Sans titre';
    if (isNew) return void addItem(d);
    if (!changed) return;
    const scope = old.rrule ? await askScope('Modifier cet élément répété', 'Modifier') : 'all';
    if (!scope) return toast('Modifications abandonnées', 'Reprendre', () => openEditor(occ, d));
    commit('Modification enregistrée', { items: editOccurrence(S.data.items, occ, ensureReminder(d), scope) });
  } else if (outcome === 'delete') {
    const scope = old.rrule ? await askScope('Supprimer cet élément répété', 'Supprimer') : 'all';
    if (scope) commit(`« ${old.title} » supprimé`, { items: removeOccurrence(S.data.items, occ, scope) });
  } else if (outcome === 'copy') {
    const { id: _i, uid: _u, ...copy } = d;
    openEditor(null, { ...copy, exdates: [], doneDates: [], done: false, rrule: null });
  } else if (changed) toast(isNew ? 'Ajout abandonné' : 'Modifications abandonnées', 'Reprendre', () => openEditor(occ, d));
}

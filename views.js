import { S, h, icon, commit, calOf, visible, toast } from './state.js';
import { DAY, HOUR, MIN, JOURS, startOfDay, startOfWeek, startOfMonth, addMonths, weekday, ymd, toDay, toMs, nowMs, fmtTime, fmtDay, fmtDuration, holiday, cap } from './lib/dates.js';
import { expand, occurrences, nextOccurrence, setSpan, editOccurrence, toggleDone, describeRule } from './lib/recur.js';
import { COLORS } from './lib/model.js';
import { plain } from './lib/parse.js';
import { openEditor, askScope, blank } from './editor.js';

export const HH = 52;
const STEP = 15 * MIN, main = () => document.getElementById('main');
const color = occ => ({ '--c': COLORS[calOf(occ.item).color] });
export const isBar = o => o.item.allDay || o.end - o.start >= DAY;
export const range = o => o.item.allDay ? 'toute la journée' : o.end > o.start ? `${fmtTime(o.start)} à ${fmtTime(o.end)}` : fmtTime(o.start);
const shown = () => visible().filter(i => S.data.settings.tasks || i.type !== 'task');
export const goDay = ms => { S.ui.cursor = startOfDay(ms); S.ui.view = 'day'; S.render(); };

function hint(o) {
  const i = o.item;
  return [i.title, cap(fmtDay(o.start)) + ', ' + range(o), i.place, i.rrule && cap(describeRule(i.rrule, o.start)), calOf(i).name].filter(Boolean).join('\n');
}
export const check = o => h('button', {
  type: 'button', class: 'check' + (o.done ? ' on' : ''), role: 'checkbox', 'aria-checked': String(!!o.done), 'aria-label': `Terminé : ${o.item.title}`,
  onpointerdown: e => e.stopPropagation(), onclick(e) { e.stopPropagation(); commit(o.done ? 'Tâche à refaire' : 'Tâche terminée', { items: toggleDone(S.data.items, o) }); }
}, icon('check'));

// Un élément cliquable et déplaçable
function chip(o, cls, style, origin, ...content) {
  const el = h('div', { class: `ev ${cls} ${o.item.type}${o.done ? ' done' : ''}`, style: { ...color(o), ...style }, title: hint(o) },
    h('button', { type: 'button', class: 'hit', 'aria-label': hint(o).replaceAll('\n', ', '), onclick() { if (!justDragged) openEditor(o); } }),
    o.item.type === 'task' && check(o), h('div', { class: 'txt' }, ...content));
  el.addEventListener('pointerdown', e => startDrag(e, o, origin));
  return el;
}

/* ---------- Glisser-déposer ---------- */
let justDragged = false;
const hit = (x, y) => {
  const el = document.elementsFromPoint(x, y).find(n => n.dataset?.zone);
  if (!el) return null;
  const z = { zone: el.dataset.zone, day: +el.dataset.day };
  if (z.zone === 'grid') z.min = Math.max(0, Math.min(1440, (y - el.getBoundingClientRect().top) / HH * 60));
  return z;
};
const at = z => z.day + z.min * MIN, snap = t => Math.round(t / STEP) * STEP;
export function retime(item, s, e, allDay) {
  const it = setSpan(item, s, e, allDay), def = S.data.settings.reminder;
  if (!item.start || !!item.allDay !== allDay) it.reminders = allDay ? (item.start && item.reminders.length ? [0] : []) : def == null ? [] : [def];
  return it;
}
export function preview(t) {
  document.querySelectorAll('.ghost').forEach(n => n.remove()); document.querySelectorAll('.drop').forEach(n => n.classList.remove('drop'));
  if (!t) return;
  if (t.zone === 'grid') {
    for (const col of document.querySelectorAll('.col')) {
      const d = +col.dataset.day, a = Math.max(t.s, d), b = Math.min(t.e, d + DAY);
      if (b > a) col.append(h('div', { class: 'ghost', style: { top: (a - d) / HOUR * HH + 'px', height: Math.max(18, (b - a) / HOUR * HH) + 'px' } }, `${fmtTime(t.s)} à ${fmtTime(t.e)}`));
    }
  } else for (const c of document.querySelectorAll(`[data-zone="${t.zone}"]`)) if (+c.dataset.day >= startOfDay(t.s) && +c.dataset.day < t.e) c.classList.add('drop');
}
function track(e, compute, done) {
  if (e.button !== 0 || e.pointerType === 'touch') return;
  const x0 = e.clientX, y0 = e.clientY; let moved = false, target = null, last = e, raf;
  const update = () => { const z = hit(last.clientX, last.clientY); if (z) { target = compute(z); preview(target); } };
  const loop = () => { // défilement automatique près des bords
    const sc = document.querySelector('.tg-scroll');
    if (moved && sc) { const r = sc.getBoundingClientRect(), top = r.top + (sc.querySelector('.tg-top')?.offsetHeight || 0);
      const v = last.clientY > r.bottom - 36 ? 9 : last.clientY > top && last.clientY < top + 30 ? -9 : 0; if (v) { sc.scrollTop += v; update(); } }
    raf = requestAnimationFrame(loop);
  };
  const move = ev => { last = ev; if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return; if (!moved) { moved = true; document.body.classList.add('dragging'); } update(); };
  const end = ok => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true);
    cancelAnimationFrame(raf); document.body.classList.remove('dragging'); preview(null);
    if (moved) { justDragged = true; setTimeout(() => { justDragged = false; }); }
    if (ok) done(moved ? target : null, moved);
  };
  const up = () => end(true), cancel = () => end(false), key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); end(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true); raf = requestAnimationFrame(loop);
}
export function startDrag(e, occ, origin) {
  const it = occ.item, z0 = hit(e.clientX, e.clientY), len = occ.end - occ.start, S15 = S.data.settings.duration * MIN;
  const resize = e.target.classList?.contains('grip'), grab = z0?.zone === 'grid' ? at(z0) - occ.start : 0, grabDay = z0 ? z0.day : startOfDay(occ.start || 0);
  track(e, z => {
    if (resize) return z.zone === 'grid' ? { zone: 'grid', s: occ.start, e: Math.max(occ.start + STEP, snap(at(z))), allDay: false } : null;
    if (z.zone === 'grid') {
      if (origin === 'grid') { const s = snap(at(z) - grab); return { zone: 'grid', s, e: s + Math.max(len, STEP), allDay: false }; }
      const s = Math.floor(at(z) / STEP) * STEP; return { zone: 'grid', s, e: s + (it.type === 'task' ? 30 * MIN : S15), allDay: false };
    }
    if (origin === 'grid' || !it.start) return { zone: z.zone, s: z.day, e: z.day + DAY, allDay: true };
    const d = z.day - grabDay; return { zone: z.zone, s: occ.start + d, e: occ.end + d, allDay: it.allDay };
  }, async t => {
    if (!t || (it.start && t.s === occ.start && t.e === occ.end && t.allDay === it.allDay)) return;
    const next = retime(it, t.s, t.e, t.allDay), scope = it.rrule ? await askScope('Déplacer cet élément répété', 'Déplacer') : 'all';
    if (!scope) return;
    commit(`« ${it.title} » : ${fmtDay(t.s, { today: nowMs() })}${t.allDay ? '' : `, ${fmtTime(t.s)} à ${fmtTime(t.e)}`}`, { items: editOccurrence(S.data.items, occ, next, scope) });
  });
}
function startCreate(e, day) {
  const col = e.currentTarget; col.onclick = null;
  if (e.target !== col) return;
  const z0 = hit(e.clientX, e.clientY); if (!z0) return;
  const a = at(z0);
  if (e.pointerType === 'touch') { // au doigt : glisser fait défiler, un appui simple crée
    col.onclick = () => { col.onclick = null; const s = Math.floor(a / (30 * MIN)) * 30 * MIN; openEditor(null, blank(s, s + S.data.settings.duration * MIN, false)); };
    return;
  }
  track(e, z => {
    if (z.zone !== 'grid') return { zone: 'grid', s: Math.floor(a / STEP) * STEP, e: Math.floor(a / STEP) * STEP + HOUR };
    const b = at(z); let s = Math.floor(Math.min(a, b) / STEP) * STEP, f = Math.ceil(Math.max(a, b) / STEP) * STEP; return { zone: 'grid', s, e: Math.max(f, s + STEP) };
  }, t => {
    const s = t ? t.s : Math.floor(a / (30 * MIN)) * 30 * MIN;
    openEditor(null, blank(s, t ? t.e : s + S.data.settings.duration * MIN, false));
  });
}

/* ---------- Jour et semaine ---------- */
export function columns(segs) { // côte à côte quand ça se chevauche
  segs.sort((a, b) => a.a - b.a || b.b - a.b);
  let group = [], end = -1;
  const flush = () => { const n = Math.max(0, ...group.map(s => s.col)) + 1; for (const s of group) { s.n = n; s.w = 1; while (s.col + s.w < n && !group.some(o => o.col === s.col + s.w && o.a < s.vb && o.vb > s.a)) s.w++; } group = []; };
  for (const s of segs) {
    s.vb = Math.max(s.b, s.a + 25 * MIN);
    if (s.a >= end) { flush(); end = -1; }
    let c = 0; while (group.some(o => o.col === c && o.vb > s.a)) c++;
    s.col = c; group.push(s); end = Math.max(end, s.vb);
  }
  flush(); return segs;
}
export function lanes(occs, from, n) { // empile les éléments d'une rangée de n jours
  const used = [], out = [];
  const segs = occs.map(o => { const bar = isBar(o), d0 = startOfDay(o.start), d1 = bar ? startOfDay(Math.max(o.end - 1, o.start)) : d0; return { o, bar, c0: (d0 - from) / DAY, c1: (d1 - from) / DAY }; })
    .filter(s => s.c1 >= 0 && s.c0 < n).sort((a, b) => b.bar - a.bar || Math.max(0, a.c0) - Math.max(0, b.c0) || (a.bar ? (b.c1 - b.c0) - (a.c1 - a.c0) : a.o.start - b.o.start));
  for (const s of segs) {
    s.before = s.c0 < 0; s.after = s.c1 >= n; s.c0 = Math.max(0, s.c0); s.c1 = Math.min(n - 1, s.c1);
    let l = 0; for (; ; l++) { used[l] ||= []; let free = true; for (let c = s.c0; c <= s.c1; c++) if (used[l][c]) free = false; if (free) break; }
    for (let c = s.c0; c <= s.c1; c++) used[l][c] = true;
    s.lane = l; out.push(s);
  }
  return out;
}
const barStyle = (s, n, hh, top = 0) => ({ left: `calc(${s.c0 / n * 100}% + 2px)`, width: `calc(${(s.c1 - s.c0 + 1) / n * 100}% - 5px)`, top: top + s.lane * hh + 'px' });
const barEl = (s, n, hh, top, origin) => chip(s.o, `bar${s.before ? ' before' : ''}${s.after ? ' after' : ''}`, barStyle(s, n, hh, top), origin, h('b', {}, s.o.item.title), !s.o.item.allDay && !s.before && h('span', { class: 't' }, fmtTime(s.o.start)));

export function weekDays() {
  if (S.ui.view === 'day') return [S.ui.cursor];
  const n = main().clientWidth < 620 ? 3 : 7, a = n === 7 ? startOfWeek(S.ui.cursor) : S.ui.cursor;
  return Array.from({ length: n }, (_, i) => a + i * DAY);
}
let scroll = null;
export function renderTime() {
  const days = weekDays(), n = days.length, now = nowMs(), today = startOfDay(now), from = days[0], to = from + n * DAY, hol = S.data.settings.holidays;
  const occs = expand(shown(), from, to), bars = lanes(occs.filter(isBar), from, n), rows = Math.max(0, ...bars.map(b => b.lane + 1));
  const body = h('div', { class: 'tg-body', style: { height: 24 * HH + 'px' } },
    h('div', { class: 'hours', 'aria-hidden': 'true' }, Array.from({ length: 23 }, (_, i) => h('span', { style: { top: (i + 1) * HH + 'px' } }, `${i + 1} h`))));
  for (const d of days) {
    const col = h('div', { class: `col${weekday(d) > 4 ? ' we' : ''}${d === today ? ' today' : ''}`, 'data-zone': 'grid', 'data-day': d, onpointerdown: e => startCreate(e, d) });
    const segs = occs.filter(o => !isBar(o) && o.start < d + DAY && (o.end > d || o.start >= d)).map(o => ({ o, a: Math.max(o.start, d), b: Math.min(o.end, d + DAY) }));
    for (const s of columns(segs)) {
      const o = s.o, px = Math.max(20, (s.b - s.a) / HOUR * HH - 2), cont = o.start < d, w = 100 / s.n;
      const el = chip(o, `block${px < 36 ? ' tiny' : ''}${cont ? ' cont' : ''}${o.end > d + DAY ? ' goes' : ''}${o.end < now ? ' past' : ''}`,
        { top: (s.a - d) / HOUR * HH + 'px', height: px + 'px', left: `${s.col * w}%`, width: `calc(${s.w * w}% - 4px)` }, 'grid',
        h('b', {}, o.item.title), h('span', { class: 't' }, cont ? `jusqu'à ${fmtTime(o.end)}` : px < 36 ? fmtTime(o.start) : range(o)), px > 66 && o.item.place && h('span', { class: 't' }, o.item.place));
      if (o.end <= d + DAY) el.append(h('div', { class: 'grip' }));
      col.append(el);
    }
    if (d === today) col.append(h('div', { class: 'nowline', style: { top: (now - d) / HOUR * HH + 'px' } }));
    body.append(col);
  }
  const view = h('div', { class: 'tg-scroll', style: { '--n': n } },
    h('div', { class: 'tg-top' },
      h('div', { class: 'tg-head' }, h('div', { class: 'gut' }), days.map(d => {
        const f = hol && holiday(toDay(d));
        return h('button', { type: 'button', class: 'dh' + (d === today ? ' today' : ''), 'data-day': d, 'aria-label': fmtDay(d, { year: true }), onclick: () => goDay(d) }, h('span', {}, JOURS[weekday(d)].slice(0, n === 1 ? 9 : 3) + (n === 1 ? '' : '.')), h('b', {}, String(ymd(d)[2])), f && h('small', { title: f }, f));
      })),
      h('div', { class: 'tg-all' }, h('div', { class: 'gut' }, 'journée'),
        h('div', { class: 'allgrid', style: { height: Math.max(1, rows) * 24 + 10 + 'px' } },
          days.map((d, i) => h('button', { type: 'button', class: 'allcell', tabIndex: -1, 'data-zone': 'allday', 'data-day': d, 'aria-label': `Ajouter le ${fmtDay(d)} toute la journée`, style: { left: i / n * 100 + '%', width: 100 / n + '%' }, onclick: () => openEditor(null, blank(d, d + DAY, true)) })),
          bars.map(s => barEl(s, n, 24, 3, 'bar'))))), body);
  main().replaceChildren(view);
  view.scrollTop = scroll ?? Math.max(0, (today >= from && today < to ? Math.min((now - today) / HOUR - 2.5, 13) : 7.5) * HH);
  view.addEventListener('scroll', () => { scroll = view.scrollTop; });
}

/* ---------- Mois ---------- */
export function renderMonth() {
  const m0 = startOfMonth(S.ui.cursor), from = startOfWeek(m0), end = addMonths(m0, 1), weeks = Math.ceil((end - from) / (7 * DAY)), today = startOfDay(nowMs()), occs = expand(shown(), from, from + weeks * 7 * DAY);
  const rows = Array.from({ length: weeks }, (_, w) => {
    const a = from + w * 7 * DAY;
    return h('div', { class: 'mw', 'data-a': a }, Array.from({ length: 7 }, (_, i) => {
      const d = a + i * DAY, f = S.data.settings.holidays && holiday(toDay(d));
      return h('div', { class: `mc${d < m0 || d >= end ? ' out' : ''}${i > 4 ? ' we' : ''}${d === today ? ' today' : ''}`, 'data-zone': 'month', 'data-day': d, onclick(e) { if (e.target === e.currentTarget && !justDragged) openEditor(null, blank(d + 9 * HOUR, d + 9 * HOUR + S.data.settings.duration * MIN, false)); } },
        h('button', { type: 'button', class: 'dn', 'aria-label': `Voir le ${fmtDay(d)}`, onclick: () => goDay(d) }, String(ymd(d)[2])), f && h('small', { title: f }, f));
    }));
  });
  main().replaceChildren(h('div', { class: 'month' }, h('div', { class: 'mh' }, JOURS.map(j => h('span', {}, h('i', {}, j.slice(0, 3)), h('i', { class: 'full' }, j.slice(3))))), h('div', { class: 'mb' }, rows)));
  const fit = Math.max(1, Math.floor((rows[0].clientHeight - 32) / 22));
  for (const row of rows) {
    const segs = lanes(occs, +row.dataset.a, 7), max = segs.some(s => s.lane >= fit) ? fit - 1 : fit, more = Array(7).fill(0);
    for (const s of segs) {
      if (s.lane >= max) { for (let c = s.c0; c <= s.c1; c++) more[c]++; continue; }
      row.append(s.bar ? barEl(s, 7, 22, 30, 'bar') : chip(s.o, 'line', barStyle(s, 7, 22, 30), 'line', h('span', { class: 't' }, fmtTime(s.o.start)), h('b', {}, s.o.item.title)));
    }
    more.forEach((k, c) => k && row.append(h('button', { type: 'button', class: 'more', style: { left: c / 7 * 100 + '%', width: 100 / 7 + '%', top: 30 + max * 22 + 'px' }, onclick: () => goDay(+row.dataset.a + c * DAY) }, max ? `+ ${k} autre${k > 1 ? 's' : ''}` : `${k} élément${k > 1 ? 's' : ''}`)));
  }
}

/* ---------- Liste et recherche ---------- */
function rowEl(o, from, withDate) {
  const i = o.item, many = i.start && isBar(o) && o.end - o.start > DAY, last = o.end - (i.allDay ? DAY : 0);
  return h('li', { class: 'row' + (o.done ? ' done' : ''), style: color(o) },
    h('span', { class: 'when' }, withDate ? (i.start ? cap(fmtDay(o.start, { today: nowMs(), short: true })) : 'Sans date') : i.allDay ? 'Journée' : o.start < from ? 'Suite' : fmtTime(o.start)),
    i.type === 'task' ? check(o) : h('span', { class: 'dot' }),
    h('button', { type: 'button', class: 'what', onclick: () => openEditor(o) }, h('b', {}, i.title),
      h('span', {}, [!i.start ? null : withDate ? range(o) : many ? `jusqu'au ${fmtDay(last)}` : i.allDay ? null : o.end > o.start ? `jusqu'à ${fmtTime(o.end)} (${fmtDuration((o.end - o.start) / MIN)})` : null, i.place, i.notes && i.notes.split('\n')[0].slice(0, 90)].filter(Boolean).join(', '))),
    i.rrule && h('span', { class: 'rep', title: cap(describeRule(i.rrule, o.start)) }, icon('repeat')), h('span', { class: 'cal' }, calOf(i).name));
}
const section = (title, rows, sub, cls = '') => rows.length ? h('section', { class: 'daygroup ' + cls }, h('h3', {}, title, sub && h('small', {}, sub)), h('ul', {}, rows)) : null;
export const overdue = () => { const t = startOfDay(nowMs()); return visible().filter(i => i.type === 'task' && i.start && !i.rrule && !i.done && toMs(i.end) < t).flatMap(i => occurrences(i, toMs(i.start), t + DAY)).sort((a, b) => a.start - b.start); };

export function renderList() {
  const from = S.ui.cursor, to = from + S.ui.listDays * DAY, today = startOfDay(nowMs()), groups = new Map();
  for (const o of expand(shown(), from, to)) { const d = Math.max(from, startOfDay(o.start)); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(o); }
  const late = from === today ? overdue() : [];
  if (S.data.settings.holidays) for (let d = from; d < to; d += DAY) if (holiday(toDay(d)) && !groups.has(d)) groups.set(d, []);
  const list = [...groups].sort((a, b) => a[0] - b[0]).map(([d, os]) => {
    const near = fmtDay(d, { today }), full = fmtDay(d), f = S.data.settings.holidays && holiday(toDay(d));
    return h('section', { class: 'daygroup' + (d === today ? ' today' : '') }, h('h3', {}, cap(near), h('small', {}, [near !== full && d - today < 2 * DAY && full, f].filter(Boolean).join(', '))), os.length > 0 && h('ul', {}, os.sort((a, b) => isBar(b) - isBar(a) || a.start - b.start).map(o => rowEl(o, from))));
  });
  main().replaceChildren(h('div', { class: 'list' }, section('En retard', late.map(o => rowEl(o, from, true)), null, 'late'),
    list, !list.length && !late.length && h('p', { class: 'empty' }, 'Rien de prévu sur cette période. Écrivez une phrase dans la barre du haut pour ajouter quelque chose.'),
    h('button', { type: 'button', class: 'btn wide', onclick() { S.ui.listDays += 90; S.render(); } }, `Voir après le ${fmtDay(to - DAY, { today })}`)));
}
export function renderSearch() {
  const words = plain(S.ui.query).split(/\s+/).filter(Boolean), today = startOfDay(nowMs()), up = [], past = [], none = [];
  for (const i of S.data.items) {
    const t = plain([i.title, i.place, i.notes, calOf(i).name].join(' ')); if (!words.every(w => t.includes(w))) continue;
    if (!i.start) { none.push({ item: i, key: '', start: 0, end: 0, done: i.done }); continue; }
    const n = nextOccurrence(i, today); if (n) up.push(n); else { const l = occurrences(i, toMs(i.start), today).at(-1); if (l) past.push(l); }
  }
  up.sort((a, b) => a.start - b.start); past.sort((a, b) => b.start - a.start);
  const r = o => rowEl(o, 0, true), total = up.length + past.length + none.length;
  main().replaceChildren(h('div', { class: 'list' }, section('À venir', up.slice(0, 200).map(r)), section('Sans date', none.slice(0, 200).map(r)), section('Passé', past.slice(0, 200).map(r)),
    !total && h('p', { class: 'empty' }, `Rien ne correspond à « ${S.ui.query} ».`)));
}

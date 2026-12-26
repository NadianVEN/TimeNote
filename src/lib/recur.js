import { DAY, HOUR, MIN, toMs, toDay, toStr, startOfDay, startOfWeek, weekday, addMonths, daysInMonth, ymd, JOURS, MOIS, fmtDuration } from './dates.js';

export const uid = () => globalThis.crypto.randomUUID();

// Début et fin (exclue) d'un élément en millisecondes.
export const span = it => it.allDay ? [toMs(it.start), toMs(it.end || it.start) + DAY] : [toMs(it.start), toMs(it.end || it.start)];
export const setSpan = (it, s, e, allDay) => ({ ...it, allDay, start: allDay ? toDay(s) : toStr(s), end: allDay ? toDay(Math.max(s, e - DAY)) : toStr(e) });

export const weekPos = ms => { const n = Math.ceil(ymd(ms)[2] / 7); return n === 5 ? -1 : n; };
function nthWeekday(y, m, pos, wd) {
  if (pos > 0) { const f = Date.UTC(y, m, 1); return f + ((wd - weekday(f) + 7) % 7 + (pos - 1) * 7) * DAY; }
  const l = Date.UTC(y, m, daysInMonth(y, m)); return l - ((weekday(l) - wd + 7) % 7) * DAY;
}

function* starts(it, from) {
  const s0 = toMs(it.start), r = it.rrule;
  if (!r) { yield s0; return; }
  const n = Math.max(1, r.interval || 1), tod = s0 - startOfDay(s0);
  if (r.freq === 'day') {
    for (let k = Math.max(0, Math.floor((from - s0) / (DAY * n))); ; k++) yield s0 + k * n * DAY;
  } else if (r.freq === 'week') {
    const days = r.days?.length ? [...r.days].sort((a, b) => a - b) : [weekday(s0)], w0 = startOfWeek(s0);
    for (let k = Math.max(0, Math.floor((from - w0) / (7 * DAY * n))); ; k++)
      for (const d of days) { const t = w0 + (k * n * 7 + d) * DAY + tod; if (t >= s0) yield t; }
  } else {
    const step = r.freq === 'year' ? 12 * n : n, [y0, m0, d0] = ymd(s0), [yf, mf] = ymd(from);
    const pos = weekPos(s0), wd = weekday(s0);
    for (let k = Math.max(0, Math.floor(((yf - y0) * 12 + mf - m0) / step) - 1); ; k++) {
      if (r.freq === 'month' && r.mode === 'pos') {
        const t = y0 * 12 + m0 + k * step, Y = Math.floor(t / 12);
        yield nthWeekday(Y, t - Y * 12, pos, wd) + tod;
      } else yield addMonths(s0, k * step, r.dom || d0);
    }
  }
}

// Toutes les occurrences qui touchent [from, to[.
export function occurrences(it, from, to) {
  if (!it.start) return [];
  const [s0, e0] = span(it), len = e0 - s0, out = [], ex = new Set(it.exdates || []);
  const until = it.rrule?.until ? toMs(it.rrule.until) + DAY : Infinity;
  for (const s of starts(it, from - len)) {
    if (s >= to || s >= until) break;
    const e = s + len;
    if (e <= from && !(len === 0 && s >= from)) continue;
    const key = toDay(s);
    if (ex.has(key)) continue;
    out.push({ item: it, key, start: s, end: e, done: it.type === 'task' && (it.rrule ? (it.doneDates || []).includes(key) : !!it.done) });
  }
  return out;
}
export const expand = (items, from, to) => items.flatMap(i => occurrences(i, from, to)).sort((a, b) => a.start - b.start || b.end - a.end);
export const nextOccurrence = (it, from) => { for (const y of [1, 5, 400]) { const o = occurrences(it, from, from + y * 366 * DAY)[0]; if (o) return o; } return null; };

// Aligne le début d'une série hebdomadaire sur le premier jour coché.
export function alignStart(it) {
  if (!it.start || it.rrule?.freq !== 'week' || !it.rrule.days?.length) return it;
  let [s, e] = span(it), n = 0;
  while (!it.rrule.days.includes(weekday(s + n * DAY))) n++;
  return n ? setSpan(it, s + n * DAY, e + n * DAY, it.allDay) : it;
}

const strip = it => { const { uid: _u, ...rest } = it; return rest; };
// Modifie une occurrence : scope = 'one' | 'next' | 'all'. `next` décrit l'occurrence une fois modifiée.
export function editOccurrence(items, occ, next, scope) {
  const old = occ.item, put = (...list) => items.flatMap(i => i.id === old.id ? list : [i]);
  if (!old.rrule || !old.start) return put(alignStart({ ...next, id: old.id }));
  const first = occurrences(old, toMs(old.start), occ.start + 1)[0];
  if (scope === 'next' && first && first.key === occ.key) scope = 'all';
  if (scope === 'one') {
    const done = !!occ.done;
    return put({ ...old, exdates: [...(old.exdates || []), occ.key] }, { ...strip(next), id: uid(), rrule: null, exdates: [], doneDates: [], done });
  }
  if (!next.start) return put({ ...next, id: old.id, rrule: null, exdates: [], doneDates: [] });
  const [ns, ne] = span(next), delta = ns - occ.start, dd = Math.round((startOfDay(ns) - startOfDay(occ.start)) / DAY);
  let rrule = next.rrule && { ...next.rrule };
  if (rrule && dd) {
    const same = JSON.stringify(rrule.days || null) === JSON.stringify(old.rrule.days || null);
    if (rrule.days && same) rrule.days = rrule.days.map(d => (((d + dd) % 7) + 7) % 7).sort((a, b) => a - b);
    delete rrule.dom;
  }
  const shift = list => (list || []).map(k => toDay(toMs(k) + dd * DAY));
  if (scope === 'next') {
    return put(
      { ...old, rrule: { ...old.rrule, until: toDay(startOfDay(occ.start) - DAY) } },
      alignStart({ ...strip(next), id: uid(), rrule, exdates: shift((old.exdates || []).filter(k => k >= occ.key)), doneDates: shift((old.doneDates || []).filter(k => k >= occ.key)) })
    );
  }
  const s0 = toMs(old.start) + delta;
  return put(alignStart({ ...setSpan(next, s0, s0 + (ne - ns), next.allDay), id: old.id, rrule, exdates: rrule ? shift(old.exdates) : [], doneDates: rrule ? shift(old.doneDates) : [] }));
}
export function removeOccurrence(items, occ, scope) {
  const it = occ.item;
  if (!it.rrule || scope === 'all') return items.filter(i => i.id !== it.id);
  if (scope === 'one') return items.map(i => i.id === it.id ? { ...i, exdates: [...(i.exdates || []), occ.key] } : i);
  const until = toDay(startOfDay(occ.start) - DAY);
  if (until < it.start.slice(0, 10)) return items.filter(i => i.id !== it.id);
  return items.map(i => i.id === it.id ? { ...i, rrule: { ...i.rrule, until } } : i);
}
export function toggleDone(items, occ) {
  return items.map(i => {
    if (i.id !== occ.item.id) return i;
    if (!i.rrule) return { ...i, done: !i.done };
    const d = i.doneDates || [];
    return { ...i, doneDates: d.includes(occ.key) ? d.filter(k => k !== occ.key) : [...d, occ.key] };
  });
}

export const triggerBase = occ => occ.item.allDay ? occ.start + 9 * HOUR : occ.start; // journée entière : rappel à 9 h
// Rappels dont l'heure tombe dans ]from, to].
export function dueReminders(items, from, to) {
  const out = [];
  for (const it of items) {
    if (!it.start || !it.reminders?.length) continue;
    const lead = Math.max(...it.reminders) * MIN;
    for (const o of occurrences(it, from - DAY, to + lead + DAY)) {
      if (!o.done && it.reminders.some(r => { const t = triggerBase(o) - r * MIN; return t > from && t <= to; })) out.push(o);
    }
  }
  return out;
}

export function describeRule(r, startMs) {
  if (!r) return '';
  const n = r.interval || 1;
  let s;
  if (r.freq === 'day') s = n === 1 ? 'tous les jours' : `tous les ${n} jours`;
  else if (r.freq === 'week') {
    const d = [...(r.days?.length ? r.days : [weekday(startMs)])].sort((a, b) => a - b);
    const names = d.map(i => JOURS[i]);
    if (d.join() === '0,1,2,3,4') s = 'du lundi au vendredi';
    else if (d.length === 7) s = 'tous les jours';
    else s = 'tous les ' + (names.length > 1 ? names.slice(0, -1).map(x => x + 's').join(', ') + ' et ' : '') + names.at(-1) + 's';
    if (n > 1) s += `, une semaine sur ${n}`;
  } else if (r.freq === 'month') {
    const p = weekPos(startMs), dom = r.dom || ymd(startMs)[2];
    s = (n === 1 ? 'tous les mois' : `tous les ${n} mois`) + (r.mode === 'pos'
      ? `, le ${p === -1 ? 'dernier' : ['1er', '2e', '3e', '4e'][p - 1]} ${JOURS[weekday(startMs)]}` : `, le ${dom === 1 ? '1er' : dom}`);
  } else s = n === 1 ? 'tous les ans' : `tous les ${n} ans`;
  if (r.until) { const [y, m, d] = ymd(toMs(r.until)); s += ` jusqu'au ${d === 1 ? '1er' : d} ${MOIS[m]} ${y}`; }
  return s;
}
export function describeReminder(min, allDay) {
  if (allDay) return min === 0 ? 'le jour même à 9 h' : min === 1440 ? 'la veille à 9 h' : min % 1440 === 0 ? `${min / 1440} jours avant à 9 h` : fmtDuration(min) + ' avant 9 h';
  return min === 0 ? "à l'heure pile" : fmtDuration(min) + ' avant';
}

import { DAY, MIN, toMs, toDay } from './dates.js';
import { expand } from './recur.js';

// Un créneau posé sur un jour ; une fin avant le début tombe le lendemain.
export function shiftSpan(t, day) {
  const d = toDay(day), s = toMs(`${d}T${t.from}`), e = toMs(`${d}T${t.to}`);
  return [s, e > s ? e : e + DAY];
}
// Minutes passées entre a et b dans les agendas comptés. Deux événements en même temps ne comptent qu'une fois.
export function worked(items, calendars, a, b) {
  const on = new Set(calendars.filter(c => c.hours).map(c => c.id)); let sum = 0, end = a;
  for (const o of expand(items.filter(i => i.type === 'event' && i.start && !i.allDay && on.has(i.cal)), a, b)) {
    if (o.end - o.start >= DAY) continue;
    const s = Math.max(o.start, end), e = Math.min(o.end, b); if (e > s) { sum += e - s; end = e; }
  }
  return sum / MIN;
}
export const fmtHours = min => `${Math.floor(min / 60)} h${min % 60 ? ' ' + String(min % 60).padStart(2, '0') : ''}`;

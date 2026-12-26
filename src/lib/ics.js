// Échange avec Google Agenda, Outlook, iPhone… (format .ics)
import { DAY, HOUR, MIN, toMs, toDay, toStr, startOfDay, weekday, ymd, nowMs } from './dates.js';
import { occurrences, uid, span, weekPos } from './recur.js';

const WD = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FREQ = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' };
const esc = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const unesc = s => s.replace(/\\(.)/g, (_, c) => c === 'n' || c === 'N' ? '\n' : c);
const compact = s => s.replace(/[-:]/g, '');
const enc = new TextEncoder();
function fold(line) {
  const out = []; let cur = '', n = 0;
  for (const c of line) { const b = enc.encode(c).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += c; n += b; }
  return [...out, cur].join('\r\n');
}

export function toIcs(items, calendars) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mon agenda//FR', 'CALSCALE:GREGORIAN'];
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  for (const i of items) {
    const kind = i.type === 'task' ? 'VTODO' : 'VEVENT';
    const val = (n, s) => i.allDay ? `${n};VALUE=DATE:${compact(s.slice(0, 10))}` : `${n}:${compact(s)}00`;
    L.push(`BEGIN:${kind}`, `UID:${esc(i.uid || i.id)}`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(i.title)}`);
    if (i.start) {
      L.push(val('DTSTART', i.start));
      const [s, e] = span(i);
      if (kind === 'VEVENT') L.push(val('DTEND', i.allDay ? toDay(e) : i.end));
      else if (i.end > i.start) L.push(val('DUE', i.end));
      const r = i.rrule;
      if (r) {
        const p = [`FREQ=${FREQ[r.freq]}`]; if (r.interval > 1) p.push(`INTERVAL=${r.interval}`);
        const d = r.dom || ymd(s)[2];
        if (r.freq === 'week' && r.days) p.push('BYDAY=' + r.days.map(x => WD[x]).join(','));
        if (r.freq === 'month' && r.mode === 'pos') p.push(`BYDAY=${weekPos(s)}${WD[weekday(s)]}`);
        else if (r.freq === 'month' && d === 31) p.push('BYMONTHDAY=-1');
        else if (r.freq === 'month' && d > 28) p.push('BYMONTHDAY=' + [28, 29, 30].filter(x => x <= d).join(','), 'BYSETPOS=-1');
        if (r.until) p.push('UNTIL=' + compact(r.until) + (i.allDay ? '' : 'T235959'));
        L.push('RRULE:' + p.join(';'));
        for (const x of i.exdates || []) L.push(val('EXDATE', i.allDay ? x : x + i.start.slice(10)));
      }
    }
    if (i.done) L.push('STATUS:COMPLETED');
    if (i.place) L.push('LOCATION:' + esc(i.place));
    if (i.notes) L.push('DESCRIPTION:' + esc(i.notes));
    const c = calendars.find(c => c.id === i.cal); if (c) L.push('CATEGORIES:' + esc(c.name));
    if (i.start) for (const r of i.reminders) {
      const m = i.allDay ? r - 540 : r; // journée entière : rappel compté depuis 9 h
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(i.title)}`, `TRIGGER:${m < 0 ? '' : '-'}PT${Math.abs(m)}M`, 'END:VALARM');
    }
    L.push(`END:${kind}`);
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

const WIN = { 'Romance Standard Time': 'Europe/Paris', 'W. Europe Standard Time': 'Europe/Berlin', 'GMT Standard Time': 'Europe/London', 'Central Europe Standard Time': 'Europe/Budapest', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', 'Morocco Standard Time': 'Africa/Casablanca', UTC: 'UTC' };
function zoned(ms, tz) { // heure affichée dans le fuseau tz -> heure affichée ici
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: WIN[tz] || tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const off = t => { const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t; };
    let u = ms - off(ms); u = ms - off(u);
    return nowMs(new Date(u));
  } catch { return ms; }
}
function when(p) { // -> { ms, allDay }
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?/.exec(p.value.trim());
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  if (!m[4]) return { ms, allDay: true };
  return { ms: m[6] ? nowMs(new Date(ms)) : p.params.TZID ? zoned(ms, p.params.TZID) : ms, allDay: false };
}
function duration(s) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(s.trim());
  return m ? (m[1] === '-' ? -1 : 1) * ((+(m[2] || 0) * 7 + +(m[3] || 0)) * DAY + +(m[4] || 0) * HOUR + +(m[5] || 0) * MIN) : null;
}

export function fromIcs(text, calId) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/), comps = [];
  let cur = null, alarm = null;
  for (const l of lines) {
    const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(l);
    if (!m) continue;
    const name = m[1].toUpperCase(), value = m[3];
    if (name === 'BEGIN') { if (/^VEVENT|^VTODO/i.test(value)) cur = { kind: value.toUpperCase().trim(), p: {}, ex: [], alarms: [] }; else if (/^VALARM/i.test(value)) alarm = {}; continue; }
    if (name === 'END') { if (/^VEVENT|^VTODO/i.test(value) && cur) { comps.push(cur); cur = null; } else if (/^VALARM/i.test(value)) alarm = null; continue; }
    if (!cur) continue;
    const params = Object.fromEntries([...m[2].matchAll(/;([\w-]+)=("[^"]*"|[^;]*)/g)].map(x => [x[1].toUpperCase(), x[2].replace(/^"|"$/g, '')]));
    if (alarm) { if (name === 'TRIGGER') { const d = duration(value); if (d != null && params.RELATED !== 'END') cur.alarms.push(-d / MIN); } continue; }
    if (name === 'EXDATE') { for (const v of value.split(',')) { const w = when({ value: v, params }); if (w) cur.ex.push(toDay(w.ms)); } } else cur.p[name] ??= { value, params };
  }
  const items = [], overrides = []; let skipped = 0, simplified = 0;
  for (const c of comps) {
    const g = n => c.p[n]?.value, st = c.p.DTSTART || (c.kind === 'VTODO' && c.p.DUE), s = st && when(st);
    if (g('STATUS') === 'CANCELLED' && !c.p['RECURRENCE-ID'] || (!s && c.kind === 'VEVENT')) { skipped++; continue; }
    const it = { id: uid(), uid: g('UID') ? unesc(g('UID')) : undefined, type: c.kind === 'VTODO' ? 'task' : 'event', title: unesc(g('SUMMARY') || '') || 'Sans titre', cal: calId, place: unesc(g('LOCATION') || ''), notes: unesc(g('DESCRIPTION') || ''), start: null, end: null, allDay: true, rrule: null, exdates: [...new Set(c.ex)], doneDates: [], done: g('STATUS') === 'COMPLETED', reminders: [] };
    if (s) {
      const due = c.p.DTSTART && c.p.DUE && when(c.p.DUE);
      const e = c.p.DTEND ? when(c.p.DTEND) : due && { ms: due.ms + (s.allDay ? DAY : 0) }, d = g('DURATION') && duration(g('DURATION'));
      let end = e ? e.ms : d ? s.ms + d : s.allDay ? s.ms + DAY : s.ms + (it.type === 'task' ? 30 * MIN : 0);
      it.allDay = s.allDay; it.start = s.allDay ? toDay(s.ms) : toStr(s.ms);
      it.end = s.allDay ? toDay(Math.max(s.ms, end - DAY)) : toStr(Math.max(s.ms, end));
      it.reminders = c.alarms.map(a => Math.round(s.allDay ? a + 540 : a)).filter(a => a >= 0);
      if (g('RRULE')) {
        const r = Object.fromEntries(g('RRULE').split(';').map(x => x.split('='))), freq = Object.keys(FREQ).find(k => FREQ[k] === r.FREQ);
        const by = (r.BYDAY || '').split(',').filter(Boolean), plainDays = by.map(x => WD.indexOf(x)), md = r.BYMONTHDAY;
        if (!freq) simplified++;
        else {
          const rr = { freq, interval: +r.INTERVAL || 1 }; let ok = true;
          if (freq === 'week' && by.length) { if (plainDays.includes(-1)) ok = false; else rr.days = plainDays; }
          else if (freq === 'day' && by.length) { if (plainDays.includes(-1) || rr.interval > 1) ok = false; else { rr.freq = 'week'; rr.days = plainDays; } }
          else if (freq === 'month' && by.length) {
            const own = [weekPos(s.ms) + WD[weekday(s.ms)], '-1' + WD[weekday(s.ms)], Math.ceil(ymd(s.ms)[2] / 7) + WD[weekday(s.ms)]];
            const one = by.length === 1 ? (r.BYSETPOS ? r.BYSETPOS + by[0] : by[0].replace('+', '')) : '';
            if (own.includes(one)) rr.mode = 'pos'; else ok = false;
          } else if (freq === 'month' && md) { if (md === '-1') rr.dom = 31; else if (r.BYSETPOS === '-1' && /^28(,29)?(,30)?$/.test(md)) rr.dom = +md.split(',').at(-1); else if (+md !== ymd(s.ms)[2]) ok = false; }
          else if (freq === 'year' && (by.length || (md && md.includes(',')))) ok = false;
          if (r.UNTIL) { const u = when({ value: r.UNTIL, params: {} }); if (u) rr.until = toDay(u.ms); }
          if (!ok) simplified++;
          else {
            it.rrule = rr;
            if (+r.COUNT) { const all = occurrences({ ...it, exdates: [] }, s.ms, s.ms + 100 * 366 * DAY).slice(0, +r.COUNT); if (all.length) rr.until = all.at(-1).key; }
          }
        }
      }
    }
    if (c.p['RECURRENCE-ID']) { const w = when(c.p['RECURRENCE-ID']); overrides.push([it, w && toDay(w.ms), g('STATUS') === 'CANCELLED']); } else items.push(it);
  }
  for (const [it, key, cancelled] of overrides) {
    const master = items.find(m => m.uid && m.uid === it.uid && m.rrule);
    if (master && key) master.exdates = [...new Set([...master.exdates, key])];
    if (!cancelled) items.push({ ...it, uid: it.uid && `${it.uid}#${key}`, rrule: null });
  }
  return { items, skipped, simplified };
}

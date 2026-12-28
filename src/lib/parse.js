// Comprend une phrase en français : « Dentiste mardi 14h30 pendant 45 min #santé rappel 1h avant »
import { DAY, HOUR, MIN, toDay, toStr, startOfDay, startOfWeek, weekday, addMonths, daysInMonth, ymd, startOfMonth } from './dates.js';
import { alignStart } from './recur.js';

export const plain = s => [...s.replace(/[’‘]/g, "'")].map(c => { const n = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return n.length === c.length ? n : c; }).join('');

const J = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const JOUR = `(${J.join('|')})`;
const MO = ['janv(?:ier)?', 'fev(?:r(?:ier)?)?', 'mars', 'avr(?:il)?', 'mai', 'juin', 'juil(?:let)?', 'aout', 'sept(?:embre)?', 'oct(?:obre)?', 'nov(?:embre)?', 'dec(?:embre)?'];
const MOIS = `(${MO.join('|')})\\b\\.?`;
const monthOf = s => MO.findIndex(m => new RegExp(`^${m}$`).test(s));
const NUMS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15 };
const NUM = `(\\d{1,3}|${Object.keys(NUMS).join('|')})`;
const num = s => NUMS[s] ?? +s;
const DOM = '(\\d{1,2}|1er)', dom = s => parseInt(s, 10);
const MN = `(?:(?:\\s(?!\\d{2}(?:/\\d|\\s+(?:${MO.join('|')})\\b)))?(\\d{2}))?`; // minutes, sauf si c'est le début d'une date : « 15h 29/12 »
const T = `(?:(\\d{1,2})\\s?(?:h(?:eures?)?|:)${MN}(?!\\d)|(midi|minuit))`;
const PART = { matin: 9, midi: 12, 'apres-midi': 14, 'apres midi': 14, soir: 20 };
const PARTS = '(matin|midi|apres[- ]midi|soir)';
const re = s => new RegExp(s);

export function parse(text, { now, calendars = [], reminder = 10, duration = 60 }) {
  let raw = text.normalize('NFC').replace(/[’‘]/g, "'").replace(/[\u0000-\u001f]/g, ' ').trim(), s = plain(raw);
  const today = startOfDay(now), [ty, tm] = ymd(now);
  const take = (rx, fn) => {
    const m = re(rx).exec(s);
    if (!m || (fn && fn(m) === false)) return null;
    const a = m.index, b = a + m[0].length;
    raw = raw.slice(0, a) + ' \u0001 ' + raw.slice(b); s = s.slice(0, a) + ' \u0001 ' + s.slice(b);
    return m;
  };
  const clock = (h, m, w) => { if (w) return w === 'midi' ? 720 : 1440; const v = +h * 60 + +(m || 0); return +h <= 24 && +(m || 0) < 60 && v <= 1440 ? v : null; };
  const future = (m, d, y) => {
    if (m < 0 || m > 11) return null;
    const Y = y ? (+y < 100 ? 2000 + +y : +y) : ty;
    if (d < 1 || d > daysInMonth(Y, m) && !(m === 1 && d === 29)) return null;
    let t = Date.UTC(Y, m, Math.min(d, daysInMonth(Y, m)));
    if (!y && t < today) t = Date.UTC(ty + 1, m, Math.min(d, daysInMonth(ty + 1, m)));
    return t;
  };
  const nextWd = (j, extra = 0) => today + (((j - weekday(today) + 7) % 7) || 7) * DAY + extra * DAY;

  let type = null, cal = null, reminders = null, rrule = null, until = null;
  let day = null, endDay = null, t0 = null, t1 = null, dur = null, part = null, birthday = false, defTime = null;

  if (take('^(?:tache|a faire|todo)\\s*:?\\s+') || take('^-\\s+')) type = 'task';
  take('#([\\p{L}\\w-]+)'.replace('\\p{L}', 'a-z'), m => {
    const c = calendars.find(c => plain(c.name).replace(/\s+/g, '-').startsWith(m[1]));
    if (!c) return false; cal = c.id;
  });

  // Rappel
  if (take('\\bsans rappel\\b')) reminders = [];
  take("\\b(?:avec\\s+)?(?:un\\s+)?rappel\\s+a l['’ ]\\s?heure(?:\\s+pile)?\\b", () => { reminders = [0]; });
  take('\\b(?:avec\\s+)?(?:un\\s+)?rappel\\s+(?:la\\s+)?veille\\b', () => { reminders = [1440]; });
  take(`\\b(?:avec\\s+)?(?:un\\s+)?rappel(?:\\s+de)?\\s+${NUM}\\s*(minutes?|min|mn|heures?|h|jours?|j|semaines?)(?:\\s?(\\d{2}))?(?:\\s+avant)?\\b`, m => {
    const u = m[2][0] === 'm' ? 1 : m[2][0] === 'h' ? 60 : m[2][0] === 'j' ? 1440 : 10080;
    reminders = [num(m[1]) * u + (u === 60 && m[3] ? +m[3] : 0)];
  });

  const DATE = `(?:${JOUR}\\s+)?(?:${DOM}\\s+${MOIS}(?:\\s+(\\d{4}))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?)`; // 7 groupes
  const dateOf = (m, i) => m[i + 1] ? future(monthOf(m[i + 2]), dom(m[i + 1]), m[i + 3]) : future(+m[i + 5] - 1, +m[i + 4], m[i + 6]);

  take(`\\bjusqu'?\\s?au\\s+${DATE}(?![\\d/])`, m => { until = dateOf(m, 1); if (until == null) return false; });

  // Répétition
  const week = (days, interval = 1) => { rrule = { freq: 'week', interval, days }; };
  const REP = '\\b(?:tous\\s+les|toutes\\s+les|chaque)\\s+';
  take('\\b(?:du\\s+lundi\\s+au\\s+vendredi|en\\s+semaine|tous\\s+les\\s+jours\\s+(?:de\\s+la\\s+semaine|ouvres))\\b', () => week([0, 1, 2, 3, 4]))
  || take(`${REP}week-?\\s?ends?\\b`, () => week([5, 6]))
  || take(`${REP}${JOUR}s?(?:(?:\\s*(?:,|et)\\s*(?:les\\s+)?(?:${J.join('|')})s?)*)\\b`, m => week([...new Set(J.flatMap((j, i) => m[0].includes(j) ? [i] : []))]))
  || take(`\\bun\\s+${JOUR}\\s+sur\\s+${NUM}\\b`, m => week([J.indexOf(m[1])], num(m[2])))
  || take(`\\b(?:tous|toutes)\\s+les\\s+${NUM}\\s+(jours|semaines|mois|ans)\\b`, m => { rrule = { freq: { jours: 'day', semaines: 'week', mois: 'month', ans: 'year' }[m[2]], interval: num(m[1]) }; })
  || take(`${REP}(matin|midi|apres[- ]midi|soir)s?\\b`, m => { rrule = { freq: 'day', interval: 1 }; part = m[1]; })
  || take(`${REP}(jours?|semaines?|mois|annees?|ans?)\\b`, m => { rrule = { freq: { j: 'day', s: 'week', m: 'month', a: 'year' }[m[1][0]], interval: 1 }; });
  if (/^(?:l')?(?:anniversaire|anniv)\b/.test(s)) birthday = true;

  // Dans 2 heures, dans 3 jours…
  take(`\\bdans\\s+(?:(une\\s+demi[- ]heure)|${NUM}\\s*(minutes?|min|mn|heures?|h|jours?|j|semaines?|mois)\\s?(\\d{2})?)\\b`, m => {
    if (m[1]) m = [0, 0, '30', 'min'];
    const n = num(m[2]), u = m[3];
    if (u.startsWith('mo')) day = addMonths(today, n);
    else if (u[0] === 'j' || u[0] === 's') day = today + n * (u[0] === 'j' ? 1 : 7) * DAY;
    else {
      const t = Math.ceil((now + (u[0] === 'h' ? n * HOUR + +(m[4] || 0) * MIN : n * MIN)) / MIN) * MIN;
      day = startOfDay(t); t0 = (t - day) / MIN;
    }
  });

  // Plages de dates
  take(`\\bdu\\s+(?:${JOUR}\\s+)?${DOM}(?:\\s+${MOIS})?(?:\\s+(\\d{4}))?\\s+au\\s+(?:${JOUR}\\s+)?${DOM}(?:\\s+${MOIS})?(?:\\s+(\\d{4}))?(?![\\dh/:])`, m => {
    const d1 = dom(m[2]), d2 = dom(m[6]);
    let m2 = m[7] ? monthOf(m[7]) : null, m1 = m[3] ? monthOf(m[3]) : null;
    if (m2 == null && m1 == null) { m1 = m2 = d1 >= ymd(now)[2] ? tm : (tm + 1) % 12; if (d2 < d1) m2 = (m1 + 1) % 12; }
    else if (m1 == null) m1 = d1 <= d2 ? m2 : (m2 + 11) % 12;
    else if (m2 == null) m2 = d1 <= d2 ? m1 : (m1 + 1) % 12;
    const a = future(m1, d1, m[4] || (m[8] && m1 <= m2 ? m[8] : null)); if (a == null) return false;
    let y = ymd(a)[0]; let b = d2 >= 1 && d2 <= daysInMonth(y, m2) ? Date.UTC(y, m2, d2) : null; if (b == null) return false;
    if (b < a) b = Date.UTC(y + 1, m2, d2);
    day = a; endDay = b;
  })
  || take('\\bdu\\s+(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\s+au\\s+(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b', m => {
    const a = future(+m[2] - 1, +m[1], m[3]); let b = future(+m[5] - 1, +m[4], m[6]); if (a == null || b == null) return false;
    if (b < a) b = addMonths(b, 12); day = a; endDay = b;
  })
  || take(`\\b(?:du|de)\\s+${JOUR}\\s+(?:au|a)\\s+${JOUR}\\b`, m => { day = nextWd(J.indexOf(m[1])); endDay = day + ((J.indexOf(m[2]) - J.indexOf(m[1]) + 7) % 7) * DAY; });

  // Durée annoncée
  take(`\\b(?:pendant|durant|pdt|duree(?:\\s+de)?|pour)\\s+(?:(une\\s+demi[- ]heure)|${NUM}\\s*(minutes?|min|mn|heures?|h|jours?|j)${MN})\\b`, m => {
    if (m[1]) dur = 30;
    else if (m[3][0] === 'j') endDay = -num(m[2]);
    else dur = m[3][0] === 'h' ? num(m[2]) * 60 + +(m[4] || 0) : num(m[2]);
  });

  // Heures
  const setTime = (a, b) => { if (a == null) return false; t0 = a; if (b !== undefined) { if (b == null) return false; t1 = b; } };
  if (t0 == null) {
    take(`(?:\\b(?:de|entre)\\s+)?(?<![\\d/])(?:(\\d{1,2})|${T})\\s*(?:-|–|\\ba\\b|\\bet\\b|jusqu'a)\\s*${T}(?![\\w])`, m => {
      if (m[1] && !/^\s*(?:de|entre)|-|–/.test(m[0])) return false;
      return setTime(m[1] ? clock(m[1]) : clock(m[2], m[3], m[4]), clock(m[5], m[6], m[7]));
    })
    || take(`(?:\\b(?:a|vers|des)\\s+)?(?<![\\d/])${T}(?![\\w])(?:\\s+(?:du\\s+|de\\s+l')${PARTS})?`, m => {
      if (/^\d+ heures?/.test(m[0]) && +m[1] <= 6) return false;
      const r = setTime(clock(m[1], m[2], m[3])); if (r === false) return false; if (m[4]) part = m[4];
    });
    take(`\\bjusqu'a\\s+${T}(?!\\w)`, m => { const b = clock(m[1], m[2], m[3]); if (b == null) return false; t1 = b; });
  }
  if (dur == null && t1 == null) {
    take('\\b(\\d{1,3})\\s*(?:minutes?|min|mn)\\b', m => { dur = +m[1]; })
    || take(`\\b${NUM}\\s*heures?(?:\\s+(\\d{2}))?\\b`, m => { dur = num(m[1]) * 60 + +(m[2] || 0); })
    || (t0 != null && take(`\\b(\\d{1,2})\\s?h${MN}\\b`, m => { dur = +m[1] * 60 + +(m[2] || 0); }));
  }

  // Dates simples
  const PRE = '(?:\\b(?:pour\\s+)?(?:le|ce|du|des)\\s+|\\bpour\\s+)?';
  let nextWeek = false;
  if (day == null) {
    if (take('\\b(?:de\\s+)?(?:la\\s+)?semaine\\s+prochaine\\b')) nextWeek = true;
    take(`${PRE}(?<![\\d/])\\b${DATE}(?![\\d/])`, m => { day = dateOf(m, 1); if (day == null) return false; })
    || take(`\\b(?:pour\\s+)?(apres-demain|demain|aujourd'?hui)(?:\\s+(?:en\\s+)?${PARTS})?\\b`, m => { day = today + { a: m[1][1] === 'p' ? 2 : 0, d: 1 }[m[1][0]] * DAY; if (m[2]) part = m[2]; })
    || take(`\\b(?:ce|cet|cette)\\s+${PARTS}\\b`, m => { day = today; part = m[1]; })
    || take(`(?:\\b(?:le|ce)\\s+)?\\bweek-?\\s?end(\\s+prochain)?\\b`, m => { day = today + ((5 - weekday(today) + 7) % 7) * DAY; endDay = day + DAY; })
    || take(`(?:\\ble\\s+(?:${JOUR}\\s+)?|\\b${JOUR}\\s+)${DOM}\\b(?!\\s*(?:h\\b|:|min|€|%|/))`, m => {
      const d = dom(m[3]); if (d < 1 || d > 31) return false;
      let mo = startOfMonth(now);
      for (let i = 0; i < 12; i++, mo = addMonths(mo, 1)) { const [y, k] = ymd(mo); const t = Date.UTC(y, k, d); if (d <= daysInMonth(y, k) && t >= today) { day = t; return; } }
      return false;
    })
    || take(`(\\bce\\s+)?${PRE}\\b${JOUR}(?:\\s+${PARTS})?(\\s+prochain|\\s+en\\s+huit)?\\b`, m => {
      const j = J.indexOf(m[2]);
      day = nextWeek ? startOfWeek(today) + (7 + j) * DAY : nextWd(j, m[4]?.includes('huit') ? 7 : 0);
      if (/^\s*ce\b/.test(m[0]) && j === weekday(today)) day = today;
      if (m[3]) part = m[3];
    })
    || take('\\b(?:le\\s+)?mois\\s+prochain\\b', () => { day = addMonths(startOfMonth(now), 1); });
    if (day == null && nextWeek) day = startOfWeek(today) + 7 * DAY;
    if (part == null && day != null) take(`(?:\\b(?:au|le)\\s+)${PARTS}\\b`, m => { part = m[1]; });
  }

  if (part) {
    const p = part.replace(' ', '-');
    if (t0 == null) defTime = PART[p] * 60;
    else if (p !== 'matin' && t0 < 720 && t0 > 0) { t0 += 720; if (t1 != null && t1 <= 720) t1 += 720; }
  }
  if (t0 == null && defTime != null) t0 = defTime;

  // Titre et lieu : ce qui reste, sans les petits mots devenus orphelins
  let rest = raw, prev;
  do { prev = rest; rest = rest.replace(/(^|\s)(?:le|la|les|à|a|au|de|du|des|pour|et|vers|,|-|:)\s+(?=\u0001)/iu, '$1'); } while (rest !== prev);
  rest = rest.replace(/\u0001/g, ' ').replace(/\s+/g, ' ').trim();
  let place = '';
  const at = rest.search(/(?:^|\s)@/);
  if (at >= 0) { place = rest.slice(at).replace(/^\s*@\s*/, '').trim(); rest = rest.slice(0, at); }
  let title = rest.replace(/\s+([,.])/g, '$1').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);

  // Assemblage
  if (birthday && day != null && !rrule) { rrule = { freq: 'year', interval: 1 }; if (t0 == null && reminders == null) reminders = [0]; }
  if (day == null && t0 == null && !rrule) {
    if (until != null) { day = today; endDay = until; until = null; }
    else return { type: 'task', title, start: null, end: null, allDay: true, cal, place, notes: '', reminders: [], rrule: null };
  }
  type ||= 'event';
  if (day == null) {
    day = today;
    const passed = t0 != null && today + t0 * MIN <= now;
    if (rrule?.days) { while (!rrule.days.includes(weekday(day)) || (day === today && passed)) day += DAY; }
    else if (passed) day += DAY;
  }
  if (until != null) { if (rrule) rrule.until = toDay(until); else if (until > day && endDay == null) endDay = until; }
  if (endDay != null && endDay < 0 && endDay > -400) endDay = day + (-endDay - 1) * DAY;
  let out;
  if (t0 == null) out = { start: toDay(day), end: toDay(endDay && endDay > day ? endDay : day), allDay: true };
  else {
    const a = day + t0 * MIN;
    let b = t1 != null ? (endDay && endDay > day ? endDay : day) + t1 * MIN : endDay && endDay > day ? endDay + t0 * MIN + duration * MIN : a + (dur || (type === 'task' ? 30 : duration)) * MIN;
    if (b <= a) b += DAY;
    out = { start: toStr(a), end: toStr(b), allDay: false };
  }
  reminders ??= out.allDay || reminder == null ? [] : [reminder];
  return alignStart({ type, title, ...out, cal, place, notes: '', reminders, rrule });
}

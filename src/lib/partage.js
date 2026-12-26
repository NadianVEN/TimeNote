// Une semaine à partager : en texte (mail) ou codée dans un lien. Sert à l'application et à la page qui ouvre le lien.
import { DAY, MIN, MOIS, cap, fmtDay, fmtTime, toDay, toMs, ymd } from './dates.js';

const MAX = 200000, ROWS = 500, day = d => (d === 1 ? '1er' : String(d));
export function weekTitle(from) {
  const [y, m, d] = ymd(from), [Y, M, D] = ymd(from + 6 * DAY);
  return `Semaine du ${day(d)}${m !== M ? ' ' + MOIS[m] : ''}${y !== Y ? ' ' + y : ''} au ${day(D)} ${MOIS[M]} ${Y}`;
}
// rows : { title, place, start, end, allDay, color }
export const byDay = ({ from, rows }) => Array.from({ length: 7 }, (_, i) => {
  const d = from + i * DAY, long = r => r.allDay || r.end - r.start >= DAY;
  return { day: d, rows: rows.filter(r => long(r) ? r.start < d + DAY && r.end > d : Math.max(r.start, from) >= d && r.start < d + DAY)
    .map(r => ({ ...r, time: r.allDay ? 'Toute la journée' : long(r) ? (r.start >= d ? `Dès ${fmtTime(r.start)}` : r.end <= d + DAY ? `Jusqu'à ${fmtTime(r.end)}` : 'Toute la journée') : r.start < d ? `Jusqu'à ${fmtTime(r.end)}` : r.end > r.start ? `${fmtTime(r.start)} à ${fmtTime(r.end)}` : fmtTime(r.start) })) };
});
export function weekText(week) {
  const days = byDay(week).filter(d => d.rows.length).map(d => [cap(fmtDay(d.day)), ...d.rows.map(r => `- ${r.time} : ${r.title}${r.place ? ` (${r.place})` : ''}`)].join('\n'));
  return [weekTitle(week.from), ...(days.length ? days : ['Rien de prévu.'])].join('\n\n');
}

export async function encodeWeek({ from, rows }) {
  const colors = [...new Set(rows.map(r => r.color))], rel = ms => Math.round((ms - from) / MIN);
  const json = JSON.stringify([1, toDay(from), colors, rows.map(r => [r.title, rel(r.start), rel(r.end), r.allDay ? 1 : 0, colors.indexOf(r.color), ...(r.place ? [r.place] : [])])]);
  const buf = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let s = ''; for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Le contenu d'un lien peut avoir été fabriqué par n'importe qui : tout est vérifié et plafonné, null si ça ne colle pas.
export async function decodeWeek(code) {
  try {
    if (!/^[\w-]{4,60000}$/.test(code)) return null;
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder(); let json = '', n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; if ((n += value.length) > MAX) { rd.cancel(); return null; } json += dec.decode(value, { stream: true }); }
    const [v, a, colors, list] = JSON.parse(json);
    if (v !== 1 || !/^20\d\d-\d\d-\d\d$/.test(a) || !Array.isArray(list) || !Array.isArray(colors)) return null;
    const from = toMs(a), num = x => Number.isInteger(x) && Math.abs(x) < 2e6; if (toDay(from) !== a) return null;
    const rows = list.slice(0, ROWS).filter(r => Array.isArray(r) && num(r[1]) && num(r[2]) && r[2] >= r[1]).map(r => ({
      title: String(r[0] ?? '').slice(0, 300), start: from + r[1] * MIN, end: from + r[2] * MIN, allDay: r[3] === 1,
      color: /^#[0-9a-f]{6}$/.test(colors[r[4]]) ? colors[r[4]] : '#5f6b80', place: String(r[5] ?? '').slice(0, 300) }));
    return { from, rows };
  } catch { return null; }
}

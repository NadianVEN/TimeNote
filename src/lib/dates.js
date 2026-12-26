// Toutes les heures sont des heures « au mur » : on les range en UTC pour que le changement d'heure ne décale rien.
export const MIN = 60000, HOUR = 3600000, DAY = 86400000;
export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const toMs = s => { const [y, m, d, H = 0, M = 0] = s.split(/[-T:]/).map(Number); return Date.UTC(y, m - 1, d, H, M); };
export const toDay = ms => new Date(ms).toISOString().slice(0, 10);
export const toStr = ms => new Date(ms).toISOString().slice(0, 16);
export const nowMs = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
export const startOfDay = ms => Math.floor(ms / DAY) * DAY;
export const weekday = ms => (((Math.floor(ms / DAY) + 3) % 7) + 7) % 7; // lundi = 0
export const startOfWeek = ms => startOfDay(ms) - weekday(ms) * DAY;
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
export const ymd = ms => { const d = new Date(ms); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; };
export function addMonths(ms, n, dom) {
  const [y, m, d] = ymd(ms), t = y * 12 + m + n, Y = Math.floor(t / 12), M = t - Y * 12;
  return Date.UTC(Y, M, Math.min(dom ?? d, daysInMonth(Y, M))) + (ms - startOfDay(ms));
}
export const startOfMonth = ms => { const [y, m] = ymd(ms); return Date.UTC(y, m, 1); };
export function weekNumber(ms) {
  const thu = startOfWeek(ms) + 3 * DAY, y = new Date(thu).getUTCFullYear();
  return 1 + Math.floor((thu - Date.UTC(y, 0, 1)) / (7 * DAY));
}

export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const fmtTime = ms => new Date(ms).toISOString().slice(11, 16);
export function fmtDay(ms, { year = false, short = false, today = null } = {}) {
  if (today != null) {
    const n = (startOfDay(ms) - startOfDay(today)) / DAY;
    if (n === 0) return "aujourd'hui";
    if (n === 1) return 'demain';
    if (n === -1) return 'hier';
  }
  const [y, m, d] = ymd(ms), j = JOURS[weekday(ms)];
  const showYear = year || (today != null && ymd(today)[0] !== y);
  return `${short ? j.slice(0, 3) + '.' : j} ${d === 1 ? '1er' : d} ${MOIS[m]}${showYear ? ' ' + y : ''}`;
}
export function fmtDuration(min) {
  if (min >= 1440 && min % 1440 === 0) return min === 1440 ? '1 jour' : min / 1440 + ' jours';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`;
}

// Jours fériés français, calculés (aucune connexion nécessaire).
const cache = {};
export function holidays(year) {
  if (cache[year]) return cache[year];
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = b >> 2, e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  const p = Date.UTC(year, mo - 1, da), f = (M, D) => toDay(Date.UTC(year, M - 1, D));
  return (cache[year] = {
    [f(1, 1)]: "Jour de l'An", [toDay(p + DAY)]: 'Lundi de Pâques', [f(5, 1)]: 'Fête du Travail',
    [f(5, 8)]: 'Victoire 1945', [toDay(p + 39 * DAY)]: 'Ascension', [toDay(p + 50 * DAY)]: 'Lundi de Pentecôte',
    [f(7, 14)]: 'Fête nationale', [f(8, 15)]: 'Assomption', [f(11, 1)]: 'Toussaint', [f(11, 11)]: 'Armistice 1918', [f(12, 25)]: 'Noël'
  });
}
export const holiday = day => holidays(+day.slice(0, 4))[day];

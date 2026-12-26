import { nowMs, fmtTime, fmtDay, fmtDuration, cap, DAY, MIN, startOfDay } from './lib/dates.js';
import { COLORS } from './lib/model.js';
const api = window.agenda, root = document.getElementById('r');
const el = (t, c, txt, fn) => { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; if (fn) { e.type = 'button'; e.onclick = fn; } return e; };
function when(o) {
  const now = nowMs(), d = Math.round((o.start - now) / MIN), day = fmtDay(o.start, { today: now });
  if (o.allDay) return cap(day);
  const rel = d > 0 ? (d < 1440 ? `, dans ${fmtDuration(d)}` : '') : d > -2 ? ', maintenant' : d > -1440 ? `, il y a ${fmtDuration(-d)}` : '';
  return `${startOfDay(o.start) === startOfDay(now) ? '' : cap(day) + ', '}${fmtTime(o.start)}${rel}`;
}
let list = [];
function draw() {
  root.replaceChildren(...list.map(o => {
    const li = el('li'); li.style.setProperty('--c', COLORS[o.color] || COLORS.bleu);
    const act = a => () => api.reminderAct(o.id, o.key, a), body = el('button', 'rb', '', act('open')), foot = el('div', 'foot');
    body.append(el('b', '', o.title), el('span', 't', when(o))); if (o.place) body.append(el('span', 't', o.place));
    foot.append(el('button', 'btn', 'Dans 10 min', act('snooze10')), el('button', 'btn', 'Dans 1 h', act('snooze60')), el('span', 'grow'), el('button', 'btn primary', o.type === 'task' ? "C'est fait" : 'OK', act(o.type === 'task' ? 'done' : 'ok')));
    if (o.type === 'task') { const x = el('button', 'btn', 'Fermer', act('ok')); foot.insertBefore(x, foot.lastChild); }
    li.append(body, foot); return li;
  }));
  api.reminderSize(root.scrollHeight + 2); // scrollHeight : la hauteur affichée est plafonnée par la fenêtre, 2 = bordures
}
function ring() {
  const c = new AudioContext(), t = c.currentTime + 0.05;
  for (const [i, f] of [659, 880].entries()) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g).connect(c.destination); g.gain.setValueAtTime(0, t + i * 0.22); g.gain.linearRampToValueAtTime(0.22, t + i * 0.22 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.22 + 0.9); o.start(t + i * 0.22); o.stop(t + i * 0.22 + 1); }
  setTimeout(() => c.close(), 2000);
}
api.on('reminders', d => { document.documentElement.dataset.theme = d.theme; list = d.list; draw(); if (d.ring) ring(); });
setInterval(draw, 30000);
await document.fonts.ready; api.ready();

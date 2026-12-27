/* Partager une semaine : en image, par mail ou par un lien. Rien ne part tout seul : c'est vous qui collez ou envoyez. */
import { S, h, icon, api, calOf } from './state.js';
import { DAY, HOUR, JOURS, fmtTime, holiday, startOfWeek, toDay, weekNumber, weekday, ymd } from './lib/dates.js';
import { expand } from './lib/recur.js';
import { COLORS } from './lib/model.js';
import { encodeWeek, weekText, weekTitle } from './lib/partage.js';
import { columns, isBar, lanes, range } from './views.js';
import { dialog } from './editor.js';

const PX = 2, W = 1400, G = 58, PAD = 20, HH = 46, HEAD = 78, UI = '"Segoe UI Variable Text", "Segoe UI", system-ui, Roboto, sans-serif', TITLE = 'Bricolage, "Segoe UI", sans-serif';
const css = (props, get, cls = '') => { const e = h('div', { class: cls, style: { ...props, position: 'absolute', visibility: 'hidden' } }); document.body.append(e); const c = get(getComputedStyle(e)); e.remove(); return c; };
const theme = k => css({ color: `var(--${k})` }, c => c.color);

// La semaine dessinée comme à l'écran, avec les couleurs du thème, sans rien couper en haut ni en bas.
function draw(canvas, occs, from) {
  const cw = (W - G - PAD) / 7, X = i => G + i * cw, hol = S.data.settings.holidays, T = Object.fromEntries(['paper', 'ink', 'soft', 'rule', 'rule2', 'margin', 'red', 'we'].map(k => [k, theme(k)])), cache = {};
  const tone = o => { const k = calOf(o.item).color, get = (cls, fn) => css({ '--c': COLORS[k] }, fn, cls); return cache[k] ||= { bar: get('ev bar', c => [c.backgroundColor, c.color]), block: get('ev block', c => [c.backgroundColor, c.color]) }; };
  const bars = lanes(occs.filter(isBar), from, 7), rows = Math.max(0, ...bars.map(b => b.lane + 1));
  const days = Array.from({ length: 7 }, (_, i) => { const d = from + i * DAY; return { d, segs: columns(occs.filter(o => !isBar(o) && o.start < d + DAY && (o.end > d || o.start >= d)).map(o => ({ o, a: Math.max(o.start, d), b: Math.min(o.end, d + DAY) }))) }; });
  const hours = days.flatMap(({ d, segs }) => segs.map(s => [(s.a - d) / HOUR, (s.vb - d) / HOUR]));
  const lo = Math.floor(Math.min(8, ...hours.map(x => x[0]))), hi = Math.min(24, Math.ceil(Math.max(18, ...hours.map(x => x[1]))));
  const y0 = HEAD + 54 + (rows ? rows * 27 + 8 : 0), H = y0 + (hi - lo) * HH + PAD, Y = x => y0 + (x - lo) * HH;
  canvas.width = W * PX; canvas.height = H * PX;
  const c = canvas.getContext('2d'); c.scale(PX, PX); c.textBaseline = 'alphabetic';
  const rect = (x, y, w, k, f) => { c.fillStyle = f; c.fillRect(x, y, w, k); }, round = (x, y, w, k, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, k, 6); c.fill(); };
  const cut = (t, w) => { if (c.measureText(t).width <= w) return t; const a = [...t]; while (a.length && c.measureText(a.join('') + '…').width > w) a.pop(); return a.join('').trimEnd() + '…'; };
  const text = (t, x, y, font, f, w = 1e4) => { c.font = font; c.fillStyle = f; c.fillText(cut(t, w), x, y); };
  const wrap = (t, w, max) => { const out = []; let line = ''; for (const word of t.split(/\s+/)) { const next = line ? line + ' ' + word : word; if (line && c.measureText(next).width > w) { out.push(line); line = word; } else line = next; } out.push(line); return out.length > max ? [...out.slice(0, max - 1), out.slice(max - 1).join(' ')] : out; };
  rect(0, 0, W, H, T.paper); text(weekTitle(from), PAD, 50, `650 30px ${TITLE}`, T.ink);
  c.textAlign = 'right'; text(`Semaine ${weekNumber(from)}`, W - PAD, 48, `15px ${UI}`, T.soft); c.textAlign = 'left';
  days.forEach(({ d }, i) => { if (weekday(d) > 4) rect(X(i), y0, cw, H - y0 - PAD, T.we); });
  for (let x = lo; x <= hi; x++) { rect(G, Y(x), W - G - PAD, 1, T.rule); if (x > lo && x < hi) { c.textAlign = 'right'; text(`${x} h`, G - 9, Y(x) + 4, `12px ${UI}`, T.soft); c.textAlign = 'left'; } }
  for (let i = 1; i <= 7; i++) rect(X(i), HEAD, 1, H - HEAD - PAD, T.rule);
  rect(G, HEAD, 1, H - HEAD - PAD, T.margin); rect(0, y0, W - PAD, 1, T.rule2);
  days.forEach(({ d }, i) => {
    const j = JOURS[weekday(d)], f = hol && holiday(toDay(d)); text(String(ymd(d)[2]), X(i) + 10, HEAD + 25, `600 23px ${TITLE}`, T.ink); const w = c.measureText(String(ymd(d)[2])).width;
    text(j, X(i) + 16 + w, HEAD + 25, `14px ${UI}`, T.soft); if (f) text(f, X(i) + 10, HEAD + 43, `12px ${UI}`, T.red, cw - 14);
  });
  for (const s of bars) {
    const [bg, fg] = tone(s.o).bar, x = X(s.c0) + 3, w = (s.c1 - s.c0 + 1) * cw - 6, y = HEAD + 54 + s.lane * 27; round(x, y, w, 24, bg);
    text(s.o.item.title + (!s.o.item.allDay && !s.before ? `  ${fmtTime(s.o.start)}` : ''), x + 8, y + 17, `650 13px ${UI}`, fg, w - 14);
  }
  days.forEach(({ d, segs }, i) => { for (const s of segs) {
    const o = s.o, [bg, fg] = tone(o).block, u = (cw - 4) / s.n, x = X(i) + 3 + s.col * u, w = u * s.w - 3, y = Y((s.a - d) / HOUR) + 1, k = Math.max(20, (s.b - s.a) / HOUR * HH - 2), when = o.start < d ? `jusqu'à ${fmtTime(o.end)}` : range(o), bold = `650 13px ${UI}`;
    round(x, y, w, k, bg); c.save(); c.beginPath(); c.rect(x, y, w, k); c.clip();
    if (k < 38) text(`${o.item.title}  ${fmtTime(s.a)}`, x + 7, y + k / 2 + 4.5, bold, fg, w - 12);
    else {
      let n = Math.floor((k - 6) / 17), ty = y + 18; c.font = bold;
      for (const l of wrap(o.item.title, w - 13, Math.max(1, n - 1))) { text(l, x + 7, ty, bold, fg, w - 13); ty += 17; n--; }
      for (const l of [when, o.item.place]) if (l && n-- > 0) { text(l, x + 7, ty, `12.5px ${UI}`, fg, w - 13); ty += 17; }
    }
    c.restore();
  } });
}

export async function openShare() {
  const page = await api.linkPage(), on = new Set(S.data.calendars.filter(c => !c.hidden).map(c => c.id)); let from = startOfWeek(S.ui.cursor), hide = false, occs = [];
  return dialog('settings share', 'Partager une semaine', close => {
    const title = h('b', {}), canvas = h('canvas', { role: 'img' }), msg = h('p', { class: 'note', role: 'status' });
    const refresh = () => {
      occs = expand(S.data.items.filter(i => on.has(calOf(i).id) && (S.data.settings.tasks || i.type !== 'task')), from, from + 7 * DAY).map(o => ({ ...o, item: { ...o.item, title: hide ? 'Occupé' : (o.done ? '✓ ' : '') + o.item.title, place: hide ? '' : o.item.place } }));
      title.textContent = weekTitle(from); canvas.setAttribute('aria-label', 'Aperçu : ' + weekTitle(from)); msg.textContent = occs.length ? '' : 'Rien de prévu cette semaine-là.'; draw(canvas, occs, from);
    };
    const week = () => ({ from, rows: occs.map(o => ({ title: o.item.title, place: o.item.place, start: o.start, end: o.end, allDay: !!o.item.allDay, color: COLORS[calOf(o.item).color] })) });
    const png = () => canvas.toDataURL('image/png'), link = async () => `${page}#${await encodeWeek(week())}`;
    const btn = (label, fn, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, async onclick() { try { const m = await fn(); if (m) msg.textContent = m; } catch { msg.textContent = "Ça n'a pas marché. Réessayez."; } } }, label);
    const mail = gmail => async () => {
      const w = week(), intro = `Bonjour,\n\nVoici ma ${weekTitle(from).toLowerCase()}`, bodies = [`${intro} :\n\n${weekText(w).split('\n\n').slice(1).join('\n\n')}\n`]; if (page) bodies.push(`${intro} :\n${await link()}\n`); bodies.push(`${intro}.\n\n`);
      await api.copyImage(png()); await api.mail(gmail, weekTitle(from), bodies); return "Le mail est prêt, il reste à choisir à qui l'envoyer. L'image est copiée : Ctrl V dans le mail pour l'ajouter.";
    };
    const step = (n, name, label) => h('button', { type: 'button', class: 'ib', 'aria-label': label, onclick() { from += n * 7 * DAY; refresh(); } }, icon(name)), way = (t, ...b) => h('div', { class: 'way' }, h('h3', {}, t), h('div', { class: 'btns' }, b));
    refresh();
    return [h('div', { class: 'sh' }, h('h2', {}, 'Partager une semaine'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Fermer', autofocus: true, onclick: () => close() }, icon('close'))), h('div', { class: 'ed-body' },
      h('div', { class: 'pick' }, step(-1, 'prev', 'Semaine précédente'), title, step(1, 'next', 'Semaine suivante')), canvas,
      S.data.calendars.length > 1 && h('div', { class: 'chips' }, S.data.calendars.map(c => { const b = h('button', { type: 'button', class: 'chip', style: { '--c': COLORS[c.color] }, role: 'checkbox', 'aria-checked': String(on.has(c.id)), onclick() { on.has(c.id) ? on.delete(c.id) : on.add(c.id); b.setAttribute('aria-checked', String(on.has(c.id))); refresh(); } }, h('span', { class: 'dot' }), c.name); return b; })),
      h('label', { class: 'tick' }, h('input', { type: 'checkbox', onchange(e) { hide = e.target.checked; refresh(); } }), 'Cacher les titres et les lieux (« Occupé »)'),
      ...(api.phone ? [
        way('Image', btn("Envoyer l'image", async () => { await api.shareImage(weekTitle(from) + '.png', png()); }, 'primary'), api.saveImage && btn('Enregistrer', async () => await api.saveImage(weekTitle(from) + '.png', png()) && 'Image enregistrée.')),
        way('Texte', btn('Envoyer le texte', async () => { await api.shareText(weekText(week())); })),
        way('Lien', btn('Envoyer le lien', async () => { await api.shareText(await link()); return "Toute personne qui a le lien peut voir cette semaine ; il ne suit pas vos changements."; }), btn('Copier', async () => { await api.copyText(await link()); return 'Lien copié.'; }))
      ] : [way('Image', btn("Copier l'image", async () => { await api.copyImage(png()); return "Image copiée : Ctrl V pour la coller dans une conversation."; }, 'primary'), btn("Enregistrer l'image", async () => await api.saveImage(weekTitle(from) + '.png', png()) && 'Image enregistrée.')),
      way('Mail', btn('Logiciel de mail', mail(false)), btn('Gmail', mail(true))),
      page && way('Lien', btn('Copier le lien', async () => { await api.copyText(await link()); return "Lien copié. Toute personne qui l'a peut voir cette semaine ; il ne suit pas vos changements."; }))])),
    msg];
  });
}

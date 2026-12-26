// Lisibilité de chaque couleur d'agenda, dans chaque thème, et des textes de l'interface : node test/couleurs.mjs <dossier temporaire> [exe]
import fs from 'node:fs'; import path from 'node:path';
import { launch, size } from './aide.mjs'; import { COLORS, DEFAULT, THEMES } from '../src/lib/model.js'; import { nowMs, startOfWeek, DAY, toDay } from '../src/lib/dates.js';
const tmp = process.argv[2], exe = process.argv[3], names = Object.keys(COLORS); let ko = 0;
await Promise.all(Object.keys(THEMES).map(async theme => {
  const dir = path.join(tmp, theme + '-' + Date.now()), d = DEFAULT(), mon = startOfWeek(nowMs()); fs.mkdirSync(dir, { recursive: true });
  d.settings.theme = theme; d.settings.askedAutostart = true; d.settings.holidays = false; d.calendars = names.map(k => ({ id: k, name: k, color: k, hidden: false }));
  d.items = names.flatMap((k, i) => { const day = toDay(mon + (i % 6) * DAY), h = 8 + 2 * Math.floor(i / 6), H = x => `${day}T${String(x).padStart(2, '0')}:00`, o = { cal: k, title: k, type: 'event', reminders: [] }; return [{ ...o, id: 'e' + i, start: H(h), end: H(h + 1) }, { ...o, id: 'a' + i, allDay: true, start: day, end: day }, { ...o, id: 't' + i, type: 'task', start: H(h + 1), end: H(h + 2) }]; });
  fs.writeFileSync(path.join(dir, 'agenda.json'), JSON.stringify(d));
  const { app, page, errors } = await launch(dir, [], exe); await size(app, 1440, 1000); await page.evaluate(() => { document.querySelector('.tg-scroll').scrollTop = 7.7 * 52; }); await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const cx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), rgb = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const L = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, C = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const desk = getComputedStyle(document.body).backgroundColor;
    const ui = [];
    const probe = document.body.appendChild(document.createElement('i')), val = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
    for (const [fg, bgs] of Object.entries({ ink: ['desk', 'paper', 'raised', 'hover', 'we'], soft: ['desk', 'paper', 'raised', 'hover'], accent: ['desk', 'paper', 'raised'], red: ['desk', 'paper', 'raised'], on: ['accent', 'red', 'ink'] })) for (const bg of bgs) ui.push([fg + ' sur ' + bg, C(val(fg), val(bg))]);
    probe.style.color = 'color-mix(in oklab, var(--accent) 45%, var(--on))'; ui.push(['bouton du message', C(getComputedStyle(probe).color, val('ink'))]); probe.remove();
    return { ui, ev: [...document.querySelectorAll('.block, .bar')].map(e => { const s = getComputedStyle(e); return [e.className, e.querySelector('b')?.textContent, C(s.color, s.backgroundColor)]; }),
      box: [...document.querySelectorAll('.box')].map(e => { const s = getComputedStyle(e); return [e.parentElement.textContent, C(s.color, s.backgroundColor), C(s.borderColor, desk)]; }) };
  });
  const low = [...r.ui.filter(x => x[1] < 4.5), ...r.ev.filter(x => x[2] < 4.5), ...r.box.filter(x => x[1] < 3 || x[2] < 1.9)]; ko += low.length + errors.length + (r.ev.length < 60) + (r.box.length !== 24);
  console.log(theme, `${r.ev.length} rendez-vous, ${r.box.length} cases ; interface min`, Math.min(...r.ui.map(x => x[1])).toFixed(2), '; texte min', Math.min(...r.ev.map(x => x[2])).toFixed(2), '; contour min', Math.min(...r.box.map(x => x[2])).toFixed(2), low.length ? 'TROP FAIBLE ' + JSON.stringify(low) : 'ok', errors.join('\n'));
  await page.screenshot({ path: path.join(tmp, theme + '.png') });
  await page.click('#addcal'); await page.waitForTimeout(250); await page.locator('dialog').screenshot({ path: path.join(tmp, theme + '-choix.png') });
  await app.evaluate(({ app }) => app.quit()).catch(() => {});
}));
process.exit(ko ? 1 : 0);

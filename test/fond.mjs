// Arrière-plans : décors de saison, image, GIF, vidéo, fichiers refusés, et lisibilité des textes par-dessus : node test/fond.mjs <dossier temporaire> [exe]
import fs from 'node:fs'; import path from 'node:path';
import { launch, size } from './aide.mjs'; import { DEFAULT, THEMES } from '../src/lib/model.js'; import { nowMs, startOfWeek, DAY, toDay } from '../src/lib/dates.js';
const tmp = path.resolve(process.argv[2]), exe = process.argv[3], dir = path.join(tmp, 'fond-' + Date.now()), wait = ms => new Promise(r => setTimeout(r, ms)); let ko = 0, n = 0;
const t = (name, ok, more = '') => { n++; if (!ok) { ko++; console.log('NON', name, more); } };
fs.mkdirSync(dir, { recursive: true });
const d = DEFAULT(), mon = startOfWeek(nowMs()); Object.assign(d.settings, { askedAutostart: true, theme: 'light' });
const plan = [[0, '09:00', '10:30', 'Réunion équipe', 'work'], [0, '18:00', '19:30', 'Natation', 'perso'], [1, '14:00', '15:00', 'Dentiste', 'sante'], [2, '10:00', '12:00', 'Présentation client', 'work'], [2, '19:00', '21:00', 'Dîner chez Léa', 'famille'], [3, '12:00', '14:00', 'Déjeuner avec Paul', 'perso'], [4, '09:30', '11:00', 'Point projet', 'work'], [4, '17:00', '18:00', 'Courses', 'famille'], [5, '15:00', '17:30', 'Anniversaire de Tom', 'famille']], cals = d.calendars.map(c => c.id);
d.items = plan.map(([day, a, b, title, cal], i) => ({ id: 'e' + i, type: 'event', title, cal: cals.includes(cal) ? cal : cals[i % cals.length], start: toDay(mon + day * DAY) + 'T' + a, end: toDay(mon + day * DAY) + 'T' + b, reminders: [] }));
fs.writeFileSync(path.join(dir, 'agenda.json'), JSON.stringify(d));
let { app, page, errors, data } = await launch(dir, [], exe); await size(app, 1440, 900); await wait(400);

// Fichiers d'essai fabriqués ici : une image rayée noir et blanc (le pire cas), un GIF de deux images, une vidéo.
const file = (name, bytes) => { const f = path.join(tmp, name); fs.writeFileSync(f, bytes); return f; };
const stripes = file('rayures.png', Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1000; const x = c.getContext('2d'); for (let i = 0; i < 1600; i += 160) { x.fillStyle = i % 320 ? '#fff' : '#000'; x.fillRect(i, 0, 160, 1000); } return c.toDataURL().split(',')[1]; }), 'base64'));
const frame = pal => [0x21, 0xf9, 4, 4, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, ...pal, 2, 2, 0x44, 1, 0];
const gif = file('anime.gif', Buffer.from([...Buffer.from('GIF89a'), 1, 0, 1, 0, 0, 0, 0, 0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0, ...frame([200, 30, 30, 0, 0, 0]), ...frame([30, 30, 200, 0, 0, 0]), 0x3b]));
const film = file('film.webm', Buffer.from(await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'), r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), out = []; r.ondataavailable = e => out.push(e.data); r.start(); for (let i = 0; i < 20; i++) { x.fillStyle = `hsl(${i * 18} 70% 50%)`; x.fillRect(0, 0, 320, 200); await new Promise(k => setTimeout(k, 50)); } await new Promise(k => { r.onstop = k; r.stop(); }); let s = ''; for (const b of new Uint8Array(await new Blob(out).arrayBuffer())) s += String.fromCharCode(b); return btoa(s); }), 'base64'));
const wrong = file('faux.png', Buffer.from('ceci est un texte')), broken = file('casse.png', fs.readFileSync(stripes).subarray(0, 60)), big = file('gros.png', ''); fs.truncateSync(big, 51e6);
const answer = f => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => f ? { canceled: false, filePaths: [f] } : { canceled: true, filePaths: [] }; }, f);
const open = async () => { await page.click('#settings'); await wait(250); }, close = async () => { await page.keyboard.press('Escape'); await wait(250); };
const state = () => page.evaluate(() => ({ fond: document.documentElement.dataset.fond || 'none', kids: [...document.querySelectorAll('#fond > *')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.tagName).join(), alert: [...document.querySelectorAll('dialog [role=alert]')].filter(e => !e.hidden).map(e => e.textContent).join(), on: document.querySelector('.fonds [aria-checked=true]')?.dataset.k }));
const kept = () => fs.readdirSync(dir).filter(f => f.startsWith('fond.')).join();
const pick = async f => { await answer(f); const other = page.locator('dialog button', { hasText: "Changer d'image" }); await (await other.isVisible() ? other : page.locator('.fonds [data-k=image]')).click(); await wait(900); };
const pixels = () => page.evaluate(() => { const c = document.querySelector('#fond canvas:last-child'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < x.length; i += 40) s = (s * 31 + x[i] + x[i + 3]) | 0; return s; });

t('aucun fond au départ', (await state()).fond === 'none');
await open(); t('six choix de fond', await page.locator('.fonds button').count() === 6); t('« Changer d\'image » caché sans image', await page.locator('dialog button', { hasText: "Changer d'image" }).isHidden());
for (const [k, kind] of [['noel', 'neige'], ['halloween', 'citrouilles'], ['automne', 'feuilles']]) { await page.click(`.themes [data-k=${k}]`); await wait(300); const v = await state(); t('décor de ' + k, v.fond === kind && v.kids === 'CANVAS,CANVAS' && v.on === 'auto', JSON.stringify(v)); }
const a = await pixels(); await wait(300); t('le décor bouge', a !== await pixels()); await page.locator('dialog label', { hasText: 'Animer le fond' }).click(); await wait(200); const b = await pixels(); await wait(300); t('animation coupée', b === await pixels() && data().settings.fondAnime === false); await page.locator('dialog label', { hasText: 'Animer le fond' }).click();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize()); await wait(400); const m = await pixels(); await wait(400); t('fenêtre réduite : le décor s\'arrête', m === await pixels()); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore()); await wait(500); const m2 = await pixels(); await wait(300); t('il repart ensuite', m2 !== await pixels());
await page.click('.themes [data-k=light]'); await wait(300); t('thème simple : pas de fond', (await state()).fond === 'none'); await page.click('.fonds [data-k=feuilles]'); await wait(300); t('décor sur un thème simple', (await state()).fond === 'feuilles' && data().settings.fond === 'feuilles');

await pick(null); t('choix annulé : rien ne change', (await state()).fond === 'feuilles' && !kept());
for (const [f, why] of [[wrong, /ne peut pas être affiché/], [broken, /ne peut pas être affiché/], [big, /trop gros/]]) { await pick(f); const v = await state(); t('refusé : ' + path.basename(f), why.test(v.alert) && v.fond === 'feuilles' && !kept(), JSON.stringify(v)); }
await pick(stripes); let v = await state(); t('image', v.fond === 'image' && v.kids === 'IMG' && v.on === 'image' && !v.alert && kept() === 'fond.png', JSON.stringify(v) + kept()); t('copie fidèle', fs.readFileSync(path.join(dir, 'fond.png')).equals(fs.readFileSync(stripes))); t("l'image n'est pas dans l'agenda", fs.statSync(path.join(dir, 'agenda.json')).size < 9000 && data().settings.fond === 'image');
await page.screenshot({ path: path.join(tmp, 'reglages-image.png') });
await pick(gif); v = await state(); t('GIF', v.kids === 'IMG' && kept() === 'fond.gif', JSON.stringify(v) + kept()); await page.locator('dialog label', { hasText: 'Animer le fond' }).click(); await wait(200); t('GIF figé', (await state()).kids === 'CANVAS'); await page.locator('dialog label', { hasText: 'Animer le fond' }).click();
await pick(film); v = await state(); const time = () => page.evaluate(() => { const x = document.querySelector('#fond video'); return x && { t: x.currentTime, p: x.paused, m: x.muted }; }), t1 = await time(); await wait(300); const t2 = await time(); t('vidéo', v.kids === 'VIDEO' && kept() === 'fond.webm' && !t2.p && t2.m && t1.t !== t2.t, JSON.stringify([v, t1, t2]));
await page.locator('dialog label', { hasText: 'Animer le fond' }).click(); await wait(200); t('vidéo en pause', (await time()).p); await page.locator('dialog label', { hasText: 'Animer le fond' }).click();
await page.click('.fonds [data-k=none]'); await wait(200); t('retiré', (await state()).fond === 'none' && !(await state()).kids); await page.click('.fonds [data-k=image]'); await wait(400); t('image gardée : remise sans la redemander', (await state()).fond === 'image');
await pick(stripes); await close();
await app.evaluate(({ app }) => app.quit()).catch(() => {}); await wait(800); t('aucune erreur', !errors.length, errors.join('\n'));
({ app, page, errors, data } = await launch(dir, [], exe)); await size(app, 1440, 900); await wait(700); t('image retrouvée au redémarrage', (await state()).fond === 'image' && (await state()).kids === 'IMG');

// Lisibilité : les textes sont effacés, puis chaque point sous eux est comparé à leur couleur. Rayures noires et blanches : aucun fond ne peut être pire.
const measure = async page => {
  const list = await page.evaluate(() => {
    const out = [], x = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), rgb = c => { x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) {
      const n = walk.currentNode, e = n.parentElement; if (!n.data.trim() || !e.closest('#page, #side') || e.closest('.block, .bar, [hidden], option') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const r = document.createRange(); r.selectNodeContents(n); const q = r.getBoundingClientRect(); if (q.width < 3 || q.height < 3 || q.bottom > innerHeight || q.right > innerWidth) continue;
      const cx = q.x + q.width / 2, cy = q.y + q.height / 2, top = document.elementFromPoint(cx, cy); if (!top || !(top === e || e.contains(top) || top.contains(e))) continue;
      let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity;
      out.push({ s: n.data.trim().slice(0, 24) + ' .' + (e.className || e.tagName), c: rgb(getComputedStyle(e).color), o, big: parseFloat(getComputedStyle(e).fontSize) >= (+getComputedStyle(e).fontWeight >= 700 ? 18.6 : 24), r: [q.x, q.y + q.height * .22, q.width, q.height * .56].map(Math.round) });
    } return out;
  });
  await page.evaluate(() => { const s = document.createElement('style'); s.id = 'sans'; s.textContent = '* { -webkit-text-fill-color: transparent !important; }'; document.head.append(s); }); await wait(120);
  const shot = (await page.screenshot()).toString('base64'); await page.evaluate(() => document.getElementById('sans').remove());
  return page.evaluate(async ([list, shot]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + shot; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); const k = i.width / innerWidth;
    const L = p => { const [r, g, b] = p.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
    return list.map(({ s, c: col, o, big, r }) => { const d = c.getImageData(r[0] * k, r[1] * k, Math.max(1, r[2] * k), Math.max(1, r[3] * k)).data, all = []; for (let j = 0; j < d.length; j += 28) { const p = [d[j], d[j + 1], d[j + 2]], a = o * col[3] / 255, f = [0, 1, 2].map(m => col[m] * a + p[m] * (1 - a)), [x, y] = [L(f), L(p)].sort((u, w) => w - u); all.push((x + .05) / (y + .05)); } all.sort((x, y) => x - y); return [s, +all[Math.floor(all.length * .02)].toFixed(2), big]; }).sort((x, y) => x[1] - y[1]);
  }, [list, shot]);
};
t('aucune erreur (suite)', !errors.length, errors.join('\n')); await app.evaluate(({ app }) => app.quit()).catch(() => {}); await wait(500);
// Quatre fenêtres à la fois, chacune avec sa copie des données
await Promise.all([0, 1, 2, 3].map(async g => {
const own = path.join(tmp, path.basename(dir) + '-' + g); fs.mkdirSync(own); for (const f of ['agenda.json', 'fond.png']) fs.copyFileSync(path.join(dir, f), path.join(own, f));
const { app, page, errors } = await launch(own, [], exe); await size(app, 1440, 900); await wait(500);
const set = async patch => { await page.evaluate(async p => (await import('./state.js')).setSetting(p), patch); await wait(450); };
for (const theme of Object.keys(THEMES).filter((_, i) => i % 4 === g)) for (const fond of ['image', ...(THEMES[theme][4] ? ['auto'] : [])]) for (const vu of [1, 2, 3]) {
  await set({ theme, fond, fondVu: vu, fondAnime: false }); const r = await measure(page), low = r.filter(x => x[1] < (x[2] ? 3 : 4.5)), min = r[0];
  t(`lisible : ${theme}, ${fond}, réglage ${vu}`, r.length > 60 && !low.length, `${r.length} textes ; min ${min?.[1]} ; ` + JSON.stringify(low.slice(0, 5))); if (vu === 2) await page.screenshot({ path: path.join(tmp, `fond-${theme}-${fond}.png`) });
}
t('aucune erreur (lisibilité ' + g + ')', !errors.length, errors.join('\n')); await app.evaluate(({ app }) => app.quit()).catch(() => {});
}));
console.log(`${n - ko} contrôles réussis sur ${n}`); process.exit(ko ? 1 : 0);

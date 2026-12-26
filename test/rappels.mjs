// Parcours complet dans la vraie application : node test/interface.mjs|rappels.mjs <dossier temporaire> [exe]
import fs from 'node:fs'; import path from 'node:path';
import { launch, size } from './aide.mjs';
import { nowMs, startOfDay, startOfWeek, DAY, HOUR, MIN, toStr, toDay, fmtTime } from '../src/lib/dates.js';
const tmp = process.argv[2], exe = process.argv[3], dir = path.join(tmp, 'essai-' + Date.now()), shots = path.join(tmp, 'shots'); fs.mkdirSync(shots, { recursive: true });
let ok = 0, ko = 0; const t = (n, c, x = '') => { c ? ok++ : ko++; if (!c) console.log('ÉCHEC', n, x); };
let { app, page, errors, data } = await launch(dir, [], exe); await size(app, 1440, 900); await page.waitForTimeout(300);
const wait = ms => page.waitForTimeout(ms), item = s => data().items.find(i => i.title === s), items = s => data().items.filter(i => i.title === s);
const quick = async s => { await page.click('#q'); await page.keyboard.type(s); await page.keyboard.press('Enter'); await wait(160); };
const mon = startOfWeek(nowMs()) + 14 * DAY, D = n => toDay(mon + n * DAY), fr = n => { const [y, m, d] = D(n).split('-'); return `${d}/${m}/${y}`; };
const col = n => page.locator('.col').nth(n), ev = s => page.locator('.ev', { hasText: s }), press = s => page.locator('dialog button', { hasText: s }).last();
const scrollTo = h => page.evaluate(h => { document.querySelector('.tg-scroll').scrollTop = h * 52; }, h);
const drag = async (a, b, steps = 12) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps }); await wait(60); await page.mouse.up(); await wait(200); };
const pt = async (n, h) => { const b = await col(n).boundingBox(); return { x: b.x + b.width / 2, y: b.y + h * 52 }; };

// Rappel réel, fenêtre fermée
const at = Math.floor(nowMs() / MIN) * MIN + MIN; await quick(`tâche Sortir le gâteau ${fmtTime(at).replace(':', 'h')} rappel à l'heure`); t('rappel posé', item('Sortir le gâteau')?.reminders.length === 1, JSON.stringify(data().items.at(-1)));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.getTitle() !== 'Rappel').close()); await wait(200); t('fermer cache', await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every(w => !w.isVisible())));
await wait(Math.max(0, at - nowMs()) + 12500); const rem = app.windows().find(w => w.url().includes('reminder')); t('fenêtre de rappel', !!rem);
const rv = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('reminder')); return w && { v: w.isVisible(), b: w.getBounds(), top: w.isAlwaysOnTop() }; });
if (rem) { const s = await rv(); t('visible et au premier plan', s.v && s.top, JSON.stringify(s)); await rem.screenshot({ path: shots + '/rappel.png' }); t('texte du rappel', (await rem.textContent('body')).includes('Sortir le gâteau')); await rem.click('button:has-text("Dans 10 min")'); await wait(400); t('reporté', !(await rv()).v && JSON.parse(fs.readFileSync(path.join(dir, 'rappels.json'))).snoozed.length === 1); }
await app.evaluate(({ app }) => app.quit()).catch(() => {}); await new Promise(r => setTimeout(r, 1200));

// Rattrapage après extinction : rappel passé pendant que l'ordinateur était éteint
const R = path.join(dir, 'rappels.json'), r0 = JSON.parse(fs.readFileSync(R)); r0.last = nowMs() - 2 * HOUR; r0.snoozed.forEach(s => { s.at = nowMs() - MIN; }); fs.writeFileSync(R, JSON.stringify(r0));
const raw = data(); raw.settings.theme = 'ocean'; raw.items.push({ id: 'rate', type: 'event', title: 'Rappel manqué', start: toStr(nowMs() - 30 * MIN), end: toStr(nowMs() + 30 * MIN), allDay: false, cal: 'perso', reminders: [10] }); fs.writeFileSync(path.join(dir, 'agenda.json'), JSON.stringify(raw));
({ app, page, errors, data } = await launch(dir, ['--hidden'], exe)); await wait(1500);
t('démarre caché', await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().includes('index')).every(w => !w.isVisible())));
const r2 = app.windows().find(w => w.url().includes('reminder')); t('rattrapage', !!r2); if (r2) t('rappel dans le thème choisi', await r2.evaluate(() => document.documentElement.dataset.theme + getComputedStyle(document.documentElement).getPropertyValue('--raised')) === 'ocean#0f2f3d' && await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every(w => ['#0B2733', '#0F2F3D'].includes(w.getBackgroundColor()))));
if (r2) { const tx = await r2.textContent('body'); t('les deux rappels', tx.includes('Rappel manqué') && tx.includes('Sortir le gâteau'), tx); await wait(500); const [vu, tout] = await r2.evaluate(() => [innerHeight, document.getElementById('r').scrollHeight]); t('la fenêtre montre tout', vu >= tout && tout > 180, vu + ' / ' + tout); await r2.screenshot({ path: shots + '/rappels2.png' }); await r2.click("button:has-text(\"C'est fait\")"); await wait(400); t("c'est fait", item('Sortir le gâteau').done || item('Sortir le gâteau').doneDates.length); await r2.click('.rb'); await wait(600); const main = app.windows().find(w => w.url().includes('index')); t('ouvrir depuis le rappel', await main.locator('dialog.editor').count() === 1 && await main.inputValue('.title') === 'Rappel manqué'); }
await app.evaluate(({ app }) => app.quit()).catch(() => {}); await new Promise(r => setTimeout(r, 1200));
// Fichier abîmé : reprise de la dernière sauvegarde
const nb = data().items.length; fs.writeFileSync(path.join(dir, 'Sauvegardes', 'agenda-2026-01-01.json'), JSON.stringify(data())); for (const f of fs.readdirSync(path.join(dir, 'Sauvegardes'))) if (!f.includes('2026-01-01')) fs.rmSync(path.join(dir, 'Sauvegardes', f)); fs.writeFileSync(path.join(dir, 'agenda.json'), '{"items":[{"id');
({ app, page, errors } = await launch(dir, [], exe)); t('reprise après fichier abîmé', (await page.evaluate(async () => (await window.agenda.load()).items.length)) === nb && fs.readdirSync(dir).some(f => f.startsWith('agenda-illisible')));
t('erreurs 2', !errors.length, errors.join('\n')); await app.evaluate(({ app }) => app.quit()).catch(() => {});
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);

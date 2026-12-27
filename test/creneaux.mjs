// Créneaux et compteur d'heures dans la vraie application : node test/creneaux.mjs <dossier temporaire> [exe]
import fs from 'node:fs'; import path from 'node:path';
import { launch, size } from './aide.mjs';
import { nowMs, startOfWeek, DAY, toDay } from '../src/lib/dates.js';
const tmp = process.argv[2], exe = process.argv[3], dir = path.join(tmp, 'creneaux-' + Date.now()), shots = path.join(tmp, 'shots'); fs.mkdirSync(shots, { recursive: true }); fs.mkdirSync(dir, { recursive: true });
let ok = 0, ko = 0; const t = (n, c, x = '') => { c ? ok++ : ko++; if (!c) console.log('ÉCHEC', n, x); };
// Un ancien fichier, sans créneaux ni compteur : rien ne doit bouger
const mon = startOfWeek(nowMs()) + 14 * DAY, D = n => toDay(mon + n * DAY);
const old = { id: 'vieux', type: 'event', title: 'Dentiste', cal: 'perso', place: '', notes: '', allDay: false, start: D(4) + 'T15:00', end: D(4) + 'T16:00', reminders: [10], rrule: null, exdates: [], doneDates: [], done: false };
fs.writeFileSync(path.join(dir, 'agenda.json'), JSON.stringify({ version: 1, items: [old], calendars: [{ id: 'perso', name: 'Perso', color: 'bleu', hidden: false }, { id: 'travail', name: 'Travail', color: 'ocre', hidden: false }], settings: { askedAutostart: true } }));
let { app, page, errors, data } = await launch(dir, [], exe); await size(app, 1440, 900);
const wait = ms => page.waitForTimeout(ms), shot = n => page.screenshot({ path: `${shots}/${n}.png` }), sums = async () => (await page.locator('#sums dd').allInnerTexts()).map(s => s.replace(/\s/g, ' '));
const boulot = () => data().items.filter(i => i.title === 'Boulot'), press = s => page.locator('dialog button', { hasText: s }).last();
const at = async (sel, n, dy) => { const b = await page.locator(sel).nth(n).boundingBox(); return [b.x + b.width / 2, b.y + dy]; };
const create = async (n, a, b, cal, place) => { await page.click('#addshift'); await page.fill('dialog [aria-label="Nom"]', n); await page.fill('[aria-label="Heure de début"]', a); await page.fill('[aria-label="Heure de fin"]', b); if (cal) await page.locator('dialog .chip', { hasText: cal }).click(); if (place) await page.fill('dialog [aria-label="Lieu"]', place); };
await wait(300); t('départ', (await sums()).join() === '0 h,0 h', await sums());
await create('Boulot', '09:00', '14:00', null, 'Librairie'); await shot('cr-fenetre');
t('durée', (await page.innerText('dialog .note')).startsWith('5 h')); await press('Créer').click(); await wait(250);
t('créneau enregistré', data().templates?.length === 1 && data().templates[0].cal === 'travail' && data().templates[0].place === 'Librairie', JSON.stringify(data().templates));
await page.click('#next'); await page.click('#next'); await wait(150);
await page.click('.shift'); await wait(150); t('bandeau', await page.isVisible('#stamp'));
await page.evaluate(() => { document.querySelector('.tg-scroll').scrollTop = 8 * 52; }); // sinon la grille suit l'heure du moment, et la nuit le bandeau couvre l'endroit cliqué
let p = await at('.col', 0, 700); await page.mouse.move(...p); await wait(100); t('aperçu', await page.locator('.ghost').count() === 1); await shot('cr-pose');
await page.mouse.click(...p); await wait(250); await page.mouse.click(...await at('.col', 1, 760)); await wait(250); await page.mouse.click(...await at('.dh', 2, 20)); await wait(250);
t('trois jours posés', boulot().map(i => i.start + i.end).join() === [0, 1, 2].map(n => D(n) + 'T09:00' + D(n) + 'T14:00').join(), JSON.stringify(boulot())); t('lieu et agenda', boulot().every(i => i.place === 'Librairie' && i.cal === 'travail'));
t('aucune fenêtre', !await page.locator('dialog[open]').count()); t('total semaine', (await sums())[0] === '15 h', await sums()); await shot('cr-total');
// Cliquer sur le créneau déjà posé le retire ; Annuler le remet
await page.locator('.ev', { hasText: 'Boulot' }).first().click(); await wait(250); t('retiré', boulot().length === 2, boulot().length); await page.click('#toast button'); await wait(250); t('annuler', boulot().length === 3);
// Cliquer sur un autre rendez-vous pose sans l'ouvrir ni le modifier
await page.evaluate(() => { document.querySelector('.tg-scroll').scrollTop = 14 * 52; }); await page.locator('.ev', { hasText: 'Dentiste' }).first().click(); await wait(250);
t('jour déjà occupé', boulot().length === 4 && !await page.locator('dialog[open]').count()); t('rendez-vous intact', JSON.stringify(data().items.find(i => i.id === 'vieux').start) === JSON.stringify(old.start));
await page.keyboard.press('Escape'); await wait(150); t('Échap arrête', !await page.isVisible('#stamp') && !await page.locator('.ghost').count());
await page.locator('.ev', { hasText: 'Dentiste' }).first().locator('.hit').click(); await wait(200); t('clic normal rétabli', await page.locator('dialog[open]').count() === 1); await page.keyboard.press('Escape'); await wait(200);
// Vue mois, nuit à cheval sur deux jours
await create('Nuit', '22:00', '06:00'); t('lendemain', (await page.innerText('dialog .note')).includes('lendemain')); await press('Créer').click(); await wait(200);
await page.click('[data-v=month]'); await wait(150); await page.locator('.shift', { hasText: 'Nuit' }).click(); await wait(150);
p = await page.locator(`.mc[data-day="${mon + 5 * DAY}"]`).boundingBox(); await page.mouse.move(p.x + 60, p.y + 60); await wait(80); await shot('cr-mois'); await page.mouse.click(p.x + 60, p.y + 60); await wait(250);
const nuit = data().items.find(i => i.title === 'Nuit'); t('nuit', nuit?.start === D(5) + 'T22:00' && nuit?.end === D(6) + 'T06:00', JSON.stringify(nuit));
await page.locator('#stamp button').click(); await wait(100); t('terminé', !await page.isVisible('#stamp'));
await page.click('[data-v=list]'); await wait(100); await page.locator('.shift', { hasText: 'Boulot' }).click(); await wait(150); t('depuis la liste', await page.locator('.col').count() === 7); await page.keyboard.press('Escape');
// Modifier un créneau ne touche pas aux jours posés
const before = JSON.stringify(boulot()); await page.locator('#shifts li', { hasText: 'Boulot' }).hover(); await page.locator('#shifts li', { hasText: 'Boulot' }).locator('.ib').click(); await page.fill('[aria-label="Heure de fin"]', '09:00'); await press('Enregistrer').click(); await wait(150);
t('fin égale au début refusée', await page.locator('dialog[open]').count() === 1); await page.fill('[aria-label="Heure de fin"]', '13:30'); await press('Enregistrer').click(); await wait(250);
t('créneau modifié', data().templates[0].to === '13:30' && JSON.stringify(boulot()) === before);
// Tarif, agenda compté ou non
await page.click('#settings'); await page.fill('[aria-label="Tarif horaire"]', '12.5'); await page.locator('[aria-label="Tarif horaire"]').blur(); await wait(150); await shot('cr-reglages'); await page.keyboard.press('Escape'); await wait(200);
t('paie', (await sums()).length === 3 && (await sums())[2].endsWith('€') && data().settings.rate === 12.5, await sums());
const wk = async () => { await page.click('#today'); await page.click('[data-v=week]'); await page.click('#next'); await page.click('#next'); await wait(150); return (await sums())[0]; };
t('semaine complète', await wk() === '28 h', await sums()); await shot('cr-paie');
const box = async n => { await page.locator('#cals li', { hasText: n }).hover(); await page.locator('#cals li', { hasText: n }).locator('.ib').click(); await wait(100); await page.locator('dialog .count').click(); if (n === 'Perso') await shot('cr-agenda'); await press('Enregistrer').click(); await wait(200); };
await box('Perso'); t('deux agendas', (await sums())[0] === '29 h', await sums()); await box('Travail'); t('un seul', (await sums())[0] === '1 h', await sums()); await box('Perso'); t('aucun', !await page.isVisible('#hours')); await box('Travail'); await box('Perso'); await box('Perso');
// Tailles et thème sombre
await page.locator('.shift', { hasText: 'Boulot' }).click();
for (const [w, k] of [[1024, 720], [768, 900], [400, 800]]) { await size(app, w, k); await wait(350); await shot('cr-l' + w); t('déborde ' + w, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#stamp, #stamp *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1))); }
await page.keyboard.press('Escape'); await page.click('#toggle'); await wait(200); await shot('cr-volet'); await page.locator('.shift', { hasText: 'Boulot' }).click(); await wait(200); t('volet refermé pour poser', !await page.isVisible('#shifts') && await page.isVisible('#stamp')); await page.keyboard.press('Escape');
await size(app, 1440, 900); await page.click('#settings'); await page.click('.themes [data-k="dark"]'); await page.keyboard.press('Escape'); await wait(200); await page.locator('.shift', { hasText: 'Boulot' }).click(); await page.mouse.move(...await at('.col', 3, 700)); await wait(150); await shot('cr-sombre'); await page.keyboard.press('Escape');
// Tout est gardé après fermeture
const saved = JSON.stringify(data()); t('erreurs page', !errors.length, errors.join('\n')); await app.evaluate(({ app }) => app.quit()).catch(() => {}); await new Promise(r => setTimeout(r, 1200));
({ app, page, errors, data } = await launch(dir, [], exe)); await size(app, 1440, 900); await page.waitForTimeout(300); t('relance', await page.locator('.shift').count() === 2 && JSON.stringify(data()) === saved); t('erreurs relance', !errors.length, errors.join('\n'));
await app.evaluate(({ app }) => app.quit()).catch(() => {}); console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);

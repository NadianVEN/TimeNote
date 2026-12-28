// Parcours complet dans la vraie application : node test/interface.mjs <dossier temporaire> [exe]
import fs from 'node:fs'; import path from 'node:path';
import { launch, size } from './aide.mjs';
import { THEMES } from '../src/lib/model.js';
import { nowMs, startOfDay, startOfWeek, DAY, HOUR, MIN, toStr, toDay, fmtTime } from '../src/lib/dates.js';
const tmp = process.argv[2], exe = process.argv[3], dir = path.join(tmp, 'essai-' + Date.now()), shots = path.join(tmp, 'shots'); fs.mkdirSync(shots, { recursive: true });
let ok = 0, ko = 0; const t = (n, c, x = '') => { c ? ok++ : ko++; if (!c) console.log('ÉCHEC', n, x); };
let { app, page, errors, data } = await launch(dir, [], exe); await size(app, 1440, 900); await page.waitForTimeout(300);
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '');
const wait = ms => page.waitForTimeout(ms), item = s => data().items.find(i => i.title === s), items = s => data().items.filter(i => i.title === s);
const quick = async s => { await page.click('#q'); await page.keyboard.type(s); await page.keyboard.press('Enter'); await wait(160); };
const mon = startOfWeek(nowMs()) + 14 * DAY, D = n => toDay(mon + n * DAY), fr = n => { const [y, m, d] = D(n).split('-'); return `${d}/${m}/${y}`; };
const col = n => page.locator('.col').nth(n), ev = s => page.locator('.ev', { hasText: s }), press = s => page.locator('dialog button', { hasText: s }).last();
const scrollTo = h => page.evaluate(h => { document.querySelector('.tg-scroll').scrollTop = h * 52; }, h);
const drag = async (a, b, steps = 12) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps }); await wait(60); await page.mouse.up(); await wait(200); };
const pt = async (n, h) => { const b = await col(n).boundingBox(); return { x: b.x + b.width / 2, y: b.y + h * 52 }; };

// Premier lancement
t('vide', data === data && !fs.existsSync(path.join(dir, 'agenda.json')));
// Ajout, date et navigation
await quick(`Réunion ${fr(0)} 10h`); t('ajout', item('Réunion')?.start === D(0) + 'T10:00', item('Réunion')?.start);
t('va à la semaine', await ev('Réunion').count() === 1);
// Déplacement
await scrollTo(8); let b = await ev('Réunion').boundingBox(), p = await pt(2, 14);
await drag({ x: b.x + 40, y: b.y + 10 }, { x: p.x, y: p.y + 10 }); t('déplacer', item('Réunion').start === D(2) + 'T14:00' && item('Réunion').end === D(2) + 'T15:00', item('Réunion').start);
// Étirement
b = await ev('Réunion').boundingBox(); await drag({ x: b.x + 40, y: b.y + b.height - 3 }, { x: b.x + 40, y: b.y + b.height + 52 }); t('étirer', item('Réunion').end === D(2) + 'T16:00', item('Réunion').end);
// Annuler / rétablir
await page.keyboard.press('Control+z'); await wait(120); t('annuler', item('Réunion').end === D(2) + 'T15:00'); await page.keyboard.press('Control+y'); await wait(120); t('rétablir', item('Réunion').end === D(2) + 'T16:00');
// Échap pendant un déplacement
b = await ev('Réunion').boundingBox(); await page.mouse.move(b.x + 30, b.y + 9); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y + 150, { steps: 6 }); await page.keyboard.press('Escape'); await page.mouse.up(); await wait(120); t('échap annule le déplacement', item('Réunion').start === D(2) + 'T14:00' && !await page.locator('dialog').count());
// Vers « journée »
b = await ev('Réunion').boundingBox(); let c = await page.locator('.allcell').nth(4).boundingBox(); await drag({ x: b.x + 30, y: b.y + 9 }, { x: c.x + 30, y: c.y + 12 }); t('vers journée', item('Réunion').allDay && item('Réunion').start === D(4), JSON.stringify(item('Réunion'))); await page.keyboard.press('Control+z'); await wait(100);
// Création à la souris + éditeur
await scrollTo(8); await drag(await pt(1, 9), await pt(1, 10.5)); await page.waitForSelector('dialog.editor'); await page.keyboard.type('Atelier <b>gras</b> & <img src=x onerror=alert(1)>');
t('heures créées', await page.inputValue('[aria-label="Heure de début"]') === '09:00' && await page.inputValue('[aria-label="Heure de fin"]') === '10:30');
await page.screenshot({ path: shots + '/editeur.png' });
await page.fill('[aria-label="Lieu"]', 'Salle 2'); await page.click('[aria-label="Agenda Travail"]'); await page.selectOption('[aria-label="Répétition"]', 'week'); await wait(80); await page.click('.days [aria-label="jeudi"]'); await page.click('[aria-label="Rappel 1 h avant"]').catch(() => t('puce rappel', false));
await page.screenshot({ path: shots + '/editeur2.png' });
await press('Ajouter').click(); await wait(250);
const A = 'Atelier <b>gras</b> & <img src=x onerror=alert(1)>'; let a = item(A);
t('éditeur', a && a.place === 'Salle 2' && a.cal === 'travail' && a.rrule?.days.join() === '1,3' && a.reminders.includes(60), JSON.stringify(a)); t('html échappé', !await page.locator('#main b b, #main img').count() && await ev('Atelier <b>').count() === 2);
// Série : une seule fois, suivantes, suppression
await scrollTo(8); b = await ev('Atelier').nth(1).boundingBox(); await drag({ x: b.x + 30, y: b.y + 9 }, { x: b.x + 30, y: b.y + 9 + 104 }); await page.screenshot({ path: shots + '/serie.png' }); await press('cette fois').click(); await wait(200);
t('déplacer une fois', items(A).length === 2 && item(A).exdates.length === 1 && items(A).some(i => !i.rrule && i.start === D(3) + 'T11:00'), JSON.stringify(items(A)));
await page.click('#next'); await wait(120); await scrollTo(8); t('suite inchangée', await ev('Atelier').count() === 2);
await ev('Atelier').first().locator('.hit').click(); await press('Supprimer').click(); await press('et les suivantes').click(); await wait(200); t('supprimer la suite', await ev('Atelier').count() === 0 && items(A).some(i => i.rrule?.until), JSON.stringify(items(A)));
await page.click('#prev'); await wait(120); t('passé gardé', await ev('Atelier').count() === 2);
// Clic, modification d'heure, passage de minuit
await scrollTo(8); await ev('Réunion').locator('.hit').click(); await page.fill('[aria-label="Heure de début"]', '22:00'); await page.keyboard.press('Tab'); await page.fill('[aria-label="Heure de fin"]', '02:00'); await page.keyboard.press('Tab'); await press('Enregistrer').click(); await wait(200);
t('passe minuit', item('Réunion').start === D(2) + 'T22:00' && item('Réunion').end === D(3) + 'T02:00', JSON.stringify(item('Réunion'))); t('nuit sur deux colonnes', await ev('Réunion').count() === 2);
// Dupliquer
await ev('Réunion').first().locator('.hit').click(); await press('Dupliquer').click(); await wait(120); await press('Ajouter').click(); await wait(150); t('dupliquer', items('Réunion').length === 2 && items('Réunion')[0].id !== items('Réunion')[1].id); await page.keyboard.press('Control+z'); await wait(120);
// Abandon puis reprise
await scrollTo(8); await ev('Réunion').first().locator('.hit').click(); await page.fill('.title', 'Réunion modifiée'); await page.keyboard.press('Escape'); await wait(150); t('abandon', !item('Réunion modifiée')); await page.click('#toast button'); await wait(150); t('reprendre', await page.inputValue('.title') === 'Réunion modifiée'); await page.keyboard.press('Escape'); await wait(100);
// Tâches
await page.fill('#note', 'Acheter une ampoule 40w demain'); await page.press('#note', 'Enter'); await wait(150); const T = 'Acheter une ampoule 40w demain'; t('note brute', item(T)?.start === null);
await scrollTo(8); b = await page.locator('.trow', { hasText: 'ampoule' }).boundingBox(); await drag({ x: b.x + 90, y: b.y + 14 }, await pt(5, 11)); t('note glissée', item(T).start === D(5) + 'T11:00' && item(T).type === 'task', JSON.stringify(item(T)));
await ev('ampoule').locator('.check').click(); await wait(150); t('cocher', item(T).done === true || item(T).doneDates?.length, JSON.stringify(item(T))); t('pas d\'éditeur en cochant', !await page.locator('dialog').count());
// Conflit annoncé
await page.click('#q'); await page.keyboard.type(`Appel ${fr(1)} 9h30`); await wait(80); t('conflit', (await page.textContent('#hintbox')).includes('En même temps que : Atelier')); await page.keyboard.press('Control+Enter'); await wait(150); t('compléter', await page.inputValue('.title') === 'Appel'); await press('Ajouter').click(); await wait(150);
// Vues
await page.keyboard.press('m'); await wait(200); t('mois', await page.locator('.mw').count() >= 4 && await ev('Réunion').count() >= 1); await page.screenshot({ path: shots + '/mois.png' });
b = await page.locator('.ev', { hasText: 'Appel' }).first().boundingBox(); c = await page.locator(`.mc[data-day="${mon + 6 * DAY}"]`).boundingBox(); await drag({ x: b.x + 30, y: b.y + 9 }, { x: c.x + 40, y: c.y + 60 }); t('glisser en mois', item('Appel').start === D(6) + 'T09:30', item('Appel').start);
await page.keyboard.press('l'); await wait(200); await page.screenshot({ path: shots + '/liste.png' }); t('liste', await page.locator('.row', { hasText: 'Appel' }).count() === 1);
await page.keyboard.press('j'); await wait(200); t('jour', await page.locator('.col').count() === 1); await page.screenshot({ path: shots + '/jour.png' });
// Recherche sans accent
await page.fill('#search', 'reunion'); await wait(150); t('recherche', await page.locator('.row', { hasText: 'Réunion' }).count() >= 1); await page.screenshot({ path: shots + '/recherche.png' }); await page.keyboard.press('Escape'); await page.keyboard.press('s');
// Agendas : masquer, créer, supprimer
await page.click('#today'); await page.click('#next'); await page.click('#next'); await wait(150); await page.click('.calrow:has-text("Travail")'); await wait(150); t('masquer', await ev('Atelier').count() === 0); await page.click('.calrow:has-text("Travail")'); await wait(120); t('réafficher', await ev('Atelier').count() === 2);
await page.click('#addcal'); await page.keyboard.type('Sport'); t('24 couleurs', await page.locator('.swatches button').count() === 24); await page.click('.swatches [aria-label="jaune"]'); await page.focus('dialog input'); await page.screenshot({ path: shots + '/agenda.png' }); await page.keyboard.press('Enter'); await wait(150); t('créer agenda', data().calendars.some(x => x.name === 'Sport' && x.color === 'jaune'));
await page.hover('#cals li:has-text("Travail")'); await page.click('[aria-label="Modifier l\'agenda Travail"]'); await press('Supprimer').click(); await wait(100); t('confirmation', (await page.textContent('dialog')).includes('2 éléments')); await press('Supprimer').click(); await wait(150); t('supprimer agenda', !item(A)); await page.click('#toast button'); await wait(150); t('suppression annulée', items(A).length === 2);
// Réglages, thème sombre
await page.click('#settings'); await wait(150); await page.screenshot({ path: shots + '/reglages.png' }); await page.click('.themes [data-k="dark"]'); await wait(250); await page.click('[aria-label="Fermer"]'); await wait(250); await page.screenshot({ path: shots + '/sombre.png' }); t('sombre', data().settings.theme === 'dark' && await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches));
// Tous les thèmes : enregistrés, appliqués, coche au bon endroit, fond de fenêtre identique au papier
await page.click('#settings'); await wait(100); t('11 thèmes + Windows', await page.locator('.themes button').count() === 12); await page.click('.fonds [data-k="none"]');
for (const [k, [name, dark, paper]] of Object.entries(THEMES)) {
  await page.click(`.themes [data-k="${k}"]`); await wait(200);
  const v = await page.evaluate(() => ({ on: [...document.querySelectorAll('.themes [aria-checked=true]')].map(b => b.dataset.k).join(), dark: matchMedia('(prefers-color-scheme: dark)').matches, bg: getComputedStyle(document.getElementById('page')).backgroundColor }));
  const hex = '#' + v.bg.match(/\d+/g).slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''), w = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.getTitle() !== 'Rappel').getBackgroundColor().toLowerCase());
  t('thème ' + name, data().settings.theme === k && v.on === k && v.dark === dark && hex === paper && w === paper, JSON.stringify({ ...v, hex, w }));
}
await page.click('.themes [data-k="auto"]'); await wait(200); t('thème Windows', data().settings.theme === 'auto' && await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource) === 'system'); await page.click('.themes [data-k="dark"]'); await page.click('[aria-label="Fermer"]');
// Export puis import
const ics = path.join(dir, 'sortie.ics'), bak = path.join(dir, 'sauvegarde.json');
await app.evaluate(({ dialog }, [ics, bak]) => { dialog.showSaveDialog = async (_w, o) => ({ filePath: o.defaultPath.endsWith('.ics') ? ics : bak }); dialog.showOpenDialog = async () => ({ filePaths: [globalThis.__f] }); }, [ics, bak]);
await page.click('#settings'); await wait(100); await press('Exporter pour').click(); await wait(200); t('export ics', fs.readFileSync(ics, 'utf8').includes('BEGIN:VEVENT'));
await page.click('#settings'); await wait(100); await press('Créer une sauvegarde').click(); await wait(200); t('sauvegarde', JSON.parse(fs.readFileSync(bak, 'utf8')).items.length === data().items.length);
const imp = async f => { await app.evaluate((_, f) => { globalThis.__f = f; }, f); await page.click('#settings'); await wait(100); await press('Importer un fichier').click(); await wait(300); };
let n = data().items.length; await imp(ics); t('import sans doublon', data().items.length === n && (await page.textContent('#toast')).includes('déjà'), await page.textContent('#toast'));
fs.writeFileSync(path.join(dir, 'Matchs.ics'), 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:m1@x\r\nDTSTART:20270110T150000\r\nDTEND:20270110T170000\r\nSUMMARY:Match\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'); await imp(path.join(dir, 'Matchs.ics')); t('import', item('Match') && data().calendars.some(x => x.name === 'Matchs'));
fs.writeFileSync(path.join(dir, 'faux.ics'), 'bonjour'); await imp(path.join(dir, 'faux.ics')); t('mauvais fichier', (await page.textContent('#toast')).includes("n'est ni un agenda"));
await imp(bak); await press('Remplacer').click(); await wait(200); t('restaurer', !item('Match'));
// Nouveautés
await page.click('#news'); await wait(300); t('MAJ : liste', (await page.locator('dialog.news li').count()) > 5 && (await page.textContent('dialog.news')).includes('Créneaux en un clic')); await page.screenshot({ path: shots + '/maj.png' });
t('MAJ : numéro de cette version en haut, puis les précédentes', (await page.textContent('dialog.news .sh .note')) === 'Version ' + version && (await page.locator('dialog.news h3').allTextContents()).join().startsWith(version + ','), await page.textContent('dialog.news .sh'));
await page.keyboard.press('Escape'); await wait(100); t('MAJ : fermée', !await page.locator('dialog.news').count());
// Petites tailles
await page.click('#settings'); await page.click('.themes [data-k="light"]'); await page.click('[aria-label="Fermer"]');
for (const [w, k] of [[1024, 720], [768, 900], [400, 800]]) { await size(app, w, k); await wait(350); await page.screenshot({ path: `${shots}/l${w}.png` }); t('déborde ' + w, await page.evaluate(() => [...document.querySelectorAll('header *, #page')].every(e => e.closest('[hidden]') || e.getBoundingClientRect().right <= innerWidth + 1))); }
await page.click('#news'); await wait(300); await page.screenshot({ path: shots + '/maj400.png' }); t('MAJ : petite fenêtre', await page.locator('dialog.news').evaluate(d => { const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })); await page.click('dialog.news [aria-label="Fermer"]');
await page.click('#toggle'); await wait(200); await page.screenshot({ path: shots + '/volet.png' }); t('volet mobile', await page.isVisible('#cals')); await page.mouse.click(380, 700); await wait(150); t('volet fermé', !await page.isVisible('#cals')); await size(app, 1440, 900); await wait(200);
t('erreurs page', !errors.length, errors.join('\n'));

await app.evaluate(({ app }) => app.quit()).catch(() => {}); console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);

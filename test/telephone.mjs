// Essais de la version téléphone dans Chrome, en taille iPhone et au doigt. Usage : npm run iphone, puis node test/telephone.mjs <dossier temporaire>
import { chromium } from 'playwright-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const out = process.argv[2]; if (!out) throw new Error('dossier temporaire ?'); fs.mkdirSync(out, { recursive: true });
let ok = 0, ko = 0; const check = (t, v, x = '') => { v ? ok++ : ko++; if (!v) console.log('✘', t, x); };
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '');
const root = path.resolve('dist/iphone'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/TimeNote\//, '') || 'index.html'); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'text/plain' }); r.end(b); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${server.address().port}/TimeNote/`;
const browser = await chromium.launch({ channel: 'chrome' });
async function open(ctx, init) {
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  if (init) await page.addInitScript(init); await page.goto(URL0); await page.waitForTimeout(600); return { page, errors };
}
const phone = o => browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Europe/Paris', ...o });
const PHOTO = () => { const c = document.createElement('canvas'); c.width = 700; c.height = 900; const x = c.getContext('2d'), d = x.createImageData(700, 900); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256; x.putImageData(d, 0, 0); return c.toDataURL().split(',')[1]; }; // du bruit : un gros fichier, envoyé en plusieurs morceaux à Android
const stored = page => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('timenote'); r.onsuccess = () => { const q = r.result.transaction('agenda').objectStore('agenda').get('agenda'); q.onsuccess = () => ok(q.result && JSON.parse(q.result)); }; }));
const pad = n => String(n).padStart(2, '0'), day = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shot = (page, n) => page.screenshot({ path: path.join(out, n + '.png') });
const over = page => page.evaluate(() => { const w = innerWidth; return [document.documentElement.scrollWidth > w, ...[...document.querySelectorAll('header *, dialog[open] *, #toast.on')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.chips, .seg'); }).slice(0, 3).map(e => e.outerHTML.slice(0, 90))].filter(Boolean); });

/* ---------- Page iPhone ---------- */
{
  const ctx = await phone(), { page, errors } = await open(ctx);
  check('bandeau installation absent hors iPhone', await page.locator('#notice').isHidden());
  await page.locator('#q').tap(); await page.keyboard.type(`dentiste demain 15h`); await page.waitForTimeout(200); await shot(page, 'ajout'); check('ajout : rien ne dépasse', !(await over(page)).length, await over(page));
  await page.locator('#hintbox button[type=submit]').tap(); await page.waitForTimeout(300);
  check('ajout rangé', (await stored(page)).items.some(i => i.title.toLowerCase() === 'dentiste')); await shot(page, 'semaine'); check('semaine : rien ne dépasse', !(await over(page)).length, await over(page));
  await page.reload(); await page.waitForTimeout(600); check('retrouvé après fermeture', (await page.locator('.ev', { hasText: /dentiste/i }).count()) > 0);
  for (const width of [390, 320]) { // fiche existante : quatre boutons en bas, tous entiers
    await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(200); await page.locator('.ev', { hasText: /dentiste/i }).first().tap(); await page.waitForTimeout(400); await shot(page, 'fiche-' + width);
    const cut = await page.evaluate(() => { const d = document.querySelector('dialog[open]').getBoundingClientRect(), b = [...document.querySelectorAll('dialog[open] .foot .btn')]; return b.length === 4 ? b.filter(e => { const r = e.getBoundingClientRect(); return r.right > d.right - 8 || r.left < d.left + 8 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent) : ['boutons : ' + b.length]; });
    check('fiche existante, boutons entiers à ' + width, !cut.length, cut); await page.evaluate(() => retour()); await page.waitForTimeout(300);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  // appui dans la grille = créer ; glisser = défiler
  const col = await page.locator('.col').first().boundingBox(), sc = await page.locator('.tg-scroll').boundingBox(), y = sc.y + sc.height * .6;
  const cdp = await ctx.newCDPSession(page), top0 = await page.evaluate(() => document.querySelector('.tg-scroll').scrollTop);
  const finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: col.x + 20, y }] : [] });
  await finger('touchStart', y); for (let k = 10; k <= 200; k += 10) { await finger('touchMove', y - k); await page.waitForTimeout(8); } await finger('touchEnd'); await page.waitForTimeout(400);
  check('glisser fait défiler', await page.evaluate(() => document.querySelector('.tg-scroll').scrollTop) > top0); check('glisser ne crée rien', !(await page.locator('dialog[open]').count()));
  await page.touchscreen.tap(col.x + col.width / 2, y); await page.waitForTimeout(300);
  check("un appui ouvre l'éditeur, une seule fois", await page.locator('dialog[open]').count() === 1); await shot(page, 'editeur'); check('éditeur : rien ne dépasse', !(await over(page)).length, await over(page));
  check('champs à 16 px', await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)));
  check('retour ferme la fenêtre', await page.evaluate(() => retour()) && !(await page.locator('dialog[open]').count()));
  await page.locator('#toggle').tap(); await page.waitForTimeout(200); await shot(page, 'volet'); check('volet ouvert', await page.locator('#side').isVisible());
  check('retour ferme le volet', await page.evaluate(() => retour()) && await page.locator('#side').isHidden()); check('retour sans rien à fermer', !(await page.evaluate(() => retour())));
  for (const v of ['Jour', 'Mois', 'Liste', 'Semaine']) { await page.locator('#views button', { hasText: v }).tap(); await page.waitForTimeout(250); await shot(page, 'vue-' + v.toLowerCase()); check(v + ' : rien ne dépasse', !(await over(page)).length, await over(page)); }
  await page.locator('#settings').tap(); await page.waitForTimeout(250); await shot(page, 'reglages'); const text = await page.locator('dialog[open]').innerText();
  check('réglages pour téléphone', /ce téléphone/.test(text) && /Comme le téléphone/.test(text) && !/Raccourcis|Ouvrir le dossier|Windows/.test(text)); check('réglages : rien ne dépasse', !(await over(page)).length, await over(page));
  await page.locator('dialog .themes button', { hasText: 'Océan' }).tap(); check('couleur du haut suit le thème', await page.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#0b2733'); await page.locator('dialog .themes button', { hasText: 'Comme' }).tap();
  // export puis import (le partage du système n'existe pas ici : téléchargement)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { navigator.canShare = undefined; [...document.querySelectorAll('dialog button')].find(b => /sauvegarde/.test(b.textContent)).click(); })]);
  const save = path.join(out, 'sauvegarde.json'); await dl.saveAs(save); check('sauvegarde complète', JSON.parse(fs.readFileSync(save, 'utf8')).items.length === 1);
  await page.waitForTimeout(200); await page.locator('#settings').tap(); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('dialog button', { hasText: 'Importer' }).tap()]); await fc.setFiles(save); await page.waitForTimeout(300);
  check('import demande avant de remplacer', /Remplacer/.test(await page.locator('dialog[open]').innerText())); await page.locator('dialog[open] button', { hasText: 'Remplacer' }).tap(); await page.waitForTimeout(200); check('import fait', (await stored(page)).items.length === 1);
  // Arrière-plan : décors de saison, puis une photo gardée après fermeture
  await page.locator('#settings').tap(); const vuFond = p => p.evaluate(() => [document.documentElement.dataset.fond || '', document.querySelector('#fond > *')?.tagName || '', document.querySelector('#fond img')?.naturalWidth || 0].join());
  for (const [k, kind] of [['noel', 'neige'], ['halloween', 'citrouilles'], ['automne', 'feuilles']]) { await page.locator(`.themes [data-k=${k}]`).tap(); await page.waitForTimeout(300); check('décor ' + k, await vuFond(page) === kind + ',CANVAS,0', await vuFond(page)); await page.evaluate(() => retour()); await page.waitForTimeout(300); await shot(page, 'fond-' + k); await page.locator('#settings').tap(); }
  await page.locator('.themes [data-k=auto]').tap(); const photo = path.join(out, 'photo.png'); fs.writeFileSync(photo, Buffer.from(await page.evaluate(PHOTO), 'base64'));
  { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.fonds [data-k=image]').tap()]); await fc.setFiles(photo); await page.waitForTimeout(900); }
  check('photo en arrière-plan', await vuFond(page) === 'image,IMG,700', await vuFond(page)); await page.locator('.fonds').scrollIntoViewIfNeeded(); await shot(page, 'fond-reglages'); check('réglages du fond : rien ne dépasse', !(await over(page)).length, await over(page)); await page.evaluate(() => retour());
  await page.reload(); await page.waitForTimeout(900); check('photo gardée après fermeture', await vuFond(page) === 'image,IMG,700', await vuFond(page)); await shot(page, 'fond-photo'); check('photo absente de la sauvegarde', JSON.stringify(await stored(page)).length < 5000);
  // partage
  await page.locator('#share').tap(); await page.waitForTimeout(300); await shot(page, 'partage'); check('partage : rien ne dépasse', !(await over(page)).length, await over(page));
  await page.evaluate(() => { window.sent = []; navigator.canShare = () => true; navigator.share = async x => { sent.push(x.files ? x.files[0].name + ' ' + x.files[0].type + ' ' + x.files[0].size : x.text); }; });
  for (const b of ["Envoyer l'image", 'Envoyer le texte', 'Envoyer le lien']) { await page.locator('dialog button', { hasText: b }).tap(); await page.waitForTimeout(200); }
  const sent = await page.evaluate(() => sent); check('envois', sent.length === 3 && /\.png image\/png \d{4,}/.test(sent[0]) && /semaine/i.test(sent[1]) && sent[2].startsWith('https://nadianven.github.io/semaine/#'), JSON.stringify(sent).slice(0, 300)); await page.evaluate(() => retour());
  // rappel à l'écran
  await page.evaluate(async () => { const d = new Date(Date.now() - 3 * 60000), p = n => String(n).padStart(2, '0'), t = x => `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; const s = JSON.parse(await new Promise(ok => { const r = indexedDB.open('timenote'); r.onsuccess = () => { const q = r.result.transaction('agenda').objectStore('agenda').get('agenda'); q.onsuccess = () => ok(q.result); }; })); s.items.push({ ...s.items[0], id: 'r1', uid: 'r1', title: 'Pain', start: t(d), end: t(new Date(+d + 36e5)), reminders: [0] }); await agenda.save(s); localStorage.setItem('rappels', String(+localStorage.getItem('rappels') - 36e5)); });
  await page.reload(); await page.waitForTimeout(700); check('rappel manqué montré', /Rappel : Pain/.test(await page.locator('#toast').innerText())); await shot(page, 'rappel');
  // agenda abîmé : dernière copie
  await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('timenote'); r.onsuccess = () => { const s = r.result.transaction('agenda', 'readwrite').objectStore('agenda'), q = s.get('agenda'); q.onsuccess = () => { s.put(q.result, 'copie-2026-01-01'); s.put('{abîmé', 'agenda').onsuccess = ok; }; }; }));
  await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('timenote'); r.onsuccess = () => { const s = r.result.transaction('agenda', 'readwrite').objectStore('agenda'); s.getAllKeys().onsuccess = e => { for (const k of e.target.result) if (k > 'copie-2026-01-01') s.delete(k); ok(); }; }; }));
  await page.reload(); await page.waitForTimeout(600); check('agenda abîmé : copie reprise', await page.evaluate(async () => (await agenda.load()).items.length) === 2);
  // sans réseau
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(400); await ctx.setOffline(true); server.closeAllConnections(); await page.reload(); await page.waitForTimeout(700);
  check("s'ouvre sans réseau", await page.locator('#title').innerText() !== '' && (await page.locator('.col, .mc, .row').count()) > 0); check('aucune erreur', !errors.length, errors.join('\n')); await ctx.close();
}
{ // Safari, page pas encore installée ; petit écran ; thème sombre
  const ctx = await phone({ viewport: { width: 320, height: 568 }, colorScheme: 'dark' }), { page, errors } = await open(ctx, () => Object.defineProperty(navigator, 'standalone', { value: false }));
  check('invite à installer', /Sur l'écran d'accueil/.test(await page.locator('#notice').innerText())); await shot(page, 'petit'); check('petit écran : rien ne dépasse', !(await over(page)).length, await over(page)); check('sombre', await page.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#151922');
  await page.locator('#notice button').tap(); check('invite refermée', await page.locator('#notice').isHidden()); check('aucune erreur (petit)', !errors.length, errors.join('\n')); await ctx.close();
}

/* ---------- Android : le pont Java est imité ---------- */
{
  const fake = () => { const log = window.log = [], q = window.queue = []; window.etatMaj = { version: '1.2.0', auto: true, prete: '', seule: true, permis: true, accord: false }; window.morceaux = []; window.Pont = { aFond: () => !!window.recu, fond: (b, debut, fin) => { if (debut) window.morceaux = []; window.morceaux.push(b); if (fin) window.recu = true; return !window.plein; }, maj: () => JSON.stringify(window.etatMaj), majAuto: v => log.push(['auto', v]), majChercher: () => log.push(['chercher']), majInstaller: () => log.push(['installer']), bloque: () => !!window.coupe, autoriser: () => log.push(['autoriser']), lire: () => localStorage.a || '', ecrire: t => { localStorage.a = t; return true; }, planifier: t => { log.push(['plan', JSON.parse(t)]); }, evenements: () => JSON.stringify(q.splice(0)), enregistrer: (n, m, b) => { log.push(['file', n, m, b.length]); q.push({ type: 'file', ok: true }); setTimeout(() => pont(), 50); }, partager: (n, b) => log.push(['share', n, b.length]), partagerTexte: t => log.push(['text', t]), copier: t => log.push(['copy', t]), couleur: (c, d) => log.push(['color', c, d]), nuit: () => !!window.noir }; };
  const ctx = await phone({ viewport: { width: 412, height: 915 } }), { page, errors } = await open(ctx, fake);
  { // Photo d'arrière-plan : envoyée par morceaux au téléphone, sans rien perdre
    const photo = path.join(out, 'photo-android.png'), bytes = Buffer.from(await page.evaluate(PHOTO), 'base64'); fs.writeFileSync(photo, bytes); await page.route('**/fond', r => r.fulfill({ body: bytes, contentType: 'application/octet-stream' }));
    const pick = async () => { const o = page.locator('dialog button', { hasText: "Changer d'image" }), [fc] = await Promise.all([page.waitForEvent('filechooser'), (await o.isVisible() ? o : page.locator('.fonds [data-k=image]')).tap()]); await fc.setFiles(photo); await page.waitForTimeout(900); };
    await page.locator('#settings').tap(); await page.waitForTimeout(200); await page.evaluate(() => { window.plein = true; }); await pick(); check('photo refusée si le téléphone est plein', await page.locator('dialog [role=alert]').isVisible() && !await page.locator('#fond img').count());
    await page.evaluate(() => { window.plein = false; }); await pick(); const m = await page.evaluate(() => morceaux); check('photo reçue entière par Android', m.length > 1 && Buffer.concat(m.map(x => Buffer.from(x, 'base64'))).equals(bytes), m.length + ' morceaux'); check('photo affichée (Android)', await page.locator('#fond img').count() === 1);
    await page.locator('.fonds [data-k=none]').tap(); await page.waitForTimeout(150); await page.locator('.fonds [data-k=image]').tap(); await page.waitForTimeout(500); check('photo remise sans la redemander (Android)', await page.locator('#fond img').count() === 1); await page.locator('.fonds [data-k=auto]').tap(); await page.evaluate(() => retour());
  }
  await page.locator('#q').tap(); await page.keyboard.type('tâche appeler Paul demain 9h rappel 30 min avant'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const plan = await page.evaluate(() => log.filter(x => x[0] === 'plan').pop()[1]), r = plan.list[0]; check('rappel transmis à Android', r && r.start - r.at === 18e5 && new Date(r.at).toISOString().startsWith(day(1) + 'T08:30') && r.task, JSON.stringify(plan));
  await page.evaluate(r => { queue.push({ type: 'done', id: r.id, key: r.key }); pont(); }, r); await page.waitForTimeout(200); check('« Fait » depuis le rappel', await page.evaluate(() => JSON.parse(localStorage.a).items[0].done === true && log.filter(x => x[0] === 'plan').pop()[1].list.length === 0));
  await page.evaluate(r => { queue.push({ type: 'open', id: r.id, key: r.key }); pont(); }, r); await page.waitForTimeout(300); check('toucher le rappel ouvre la fiche', await page.locator('dialog[open]').count() === 1); await page.evaluate(() => retour());
  await page.locator('#settings').tap(); await page.locator('dialog button', { hasText: 'Exporter' }).tap(); await page.waitForTimeout(300); check('export par Android', await page.evaluate(() => log.some(x => x[0] === 'file' && x[1] === 'TimeNote.ics' && x[2] === 'text/calendar')) && /exporté/.test(await page.locator('#toast').innerText()));
  await page.locator('#share').tap(); await page.locator('dialog button', { hasText: "Envoyer l'image" }).tap(); await page.waitForTimeout(200); check('image envoyée par Android', await page.evaluate(() => log.some(x => x[0] === 'share' && x[2] > 5000)));
  await page.evaluate(() => { retour(); window.coupe = true; }); await page.locator('#settings').tap(); await page.locator('dialog button', { hasText: 'Autoriser les rappels' }).tap(); await page.waitForTimeout(200); check('rappels coupés : bouton pour les autoriser', await page.evaluate(() => log.some(x => x[0] === 'autoriser')));
  // Mises à jour
  {
    await page.evaluate(() => retour()); const n = page.locator('#notice'), t = page.locator('#toast'), dit = e => page.evaluate(e => { queue.push({ type: 'maj', ...e }); pont(); }, e), etat = e => page.evaluate(e => { Object.assign(etatMaj, e); pont(); }, e), appels = k => page.evaluate(k => log.filter(x => x[0] === k).length, k);
    check('mise à jour : aucun bandeau quand tout se fait seul', !await n.isVisible());
    await etat({ seule: false, permis: false, accord: true }); check('mise à jour : autorisation proposée une fois', /installer ses propres mises à jour/.test(await n.innerText())); await n.locator('button', { hasText: 'Autoriser' }).tap(); check('mise à jour : réglage Android ouvert', await appels('installer') === 1 && !await n.isVisible());
    await etat({ prete: '1.3.0' }); check('mise à jour prête : bandeau, avec l\'autorisation à donner', /1\.3\.0 est prêt/.test(await n.innerText()) && /autoriser TimeNote/.test(await n.innerText()));
    await etat({ permis: true, accord: false }); check('mise à jour prête et autorisée : prévient que TimeNote se ferme', /rouvrez-le/.test(await n.innerText())); await n.locator('button', { hasText: 'Installer' }).tap(); check('bouton Installer', await appels('installer') === 2);
    await n.locator('button', { hasText: 'Plus tard' }).tap(); check('« Plus tard » range le bandeau', !await n.isVisible()); await etat({ prete: '1.4.0' }); check('une version suivante est annoncée', await n.isVisible()); await etat({ prete: '', seule: true });
    await page.locator('#settings').tap(); const d = page.locator('dialog[open]'); check('réglages : version et usage d\'Internet', /version 1\.2\.0. Internet ne sert qu'à ces mises à jour/.test(await d.innerText())); { await d.locator('h3', { hasText: 'Mises à jour' }).scrollIntoViewIfNeeded(); await page.screenshot({ path: out + '/maj-reglages.png' }); }
    await d.locator('label', { hasText: 'automatiquement' }).tap(); check('réglages : automatique coupé', await page.evaluate(() => log.some(x => x[0] === 'auto' && x[1] === false))); await d.locator('button', { hasText: 'Chercher maintenant' }).tap(); check('réglages : chercher', await appels('chercher') === 1 && /Recherche/.test(await t.innerText()));
    await dit({ recherche: 'rien' }); check('recherche : à jour', /à jour/.test(await t.innerText())); await dit({ recherche: 'erreur' }); check('recherche : sans connexion', /connexion/.test(await t.innerText()));
    await etat({ prete: '1.3.0', seule: true }); await dit({ recherche: 'prete' }); await t.locator('button', { hasText: 'Installer' }).tap(); check('recherche : installer aussitôt', await appels('installer') === 3);
    await dit({ echec: '1.3.0' }); check('échec annoncé', /n'a pas pu/.test(await t.innerText())); await etat({ prete: '' }); await dit({ faite: '1.3.0' }); await t.locator('button').tap(); check('installée : ouvre les nouveautés', /Mises à jour automatiques/.test(await d.innerText())); await page.waitForTimeout(350); check('nouveautés : numéro de cette version en haut', (await d.locator('.sh .note').innerText()) === 'Version ' + version && (await d.locator('h3').first().innerText()) === version); check('nouveautés : tient dans la largeur', await d.evaluate(e => [...e.querySelectorAll('*')].every(x => x.getBoundingClientRect().right <= innerWidth))); await page.screenshot({ path: out + '/maj-versions.png' }); await page.evaluate(() => retour());
    { await etat({ prete: '1.5.0', seule: false, permis: false }); await page.screenshot({ path: out + '/maj-bandeau.png' }); await etat({ prete: '', seule: true, permis: true }); }
  }
  // Un créneau posé au doigt ne doit pas ouvrir en plus la fiche d'un nouveau rendez-vous
  await page.evaluate(() => { const d = JSON.parse(localStorage.a); d.templates = [{ id: 'm', title: 'Matin', from: '09:00', to: '12:00', cal: d.calendars[0].id, place: '' }]; localStorage.a = JSON.stringify(d); }); await page.reload(); await page.waitForTimeout(500);
  if (!await page.locator('.shift').first().isVisible()) { await page.locator('#toggle').tap(); await page.waitForTimeout(300); }
  await page.locator('.shift').first().tap(); await page.waitForTimeout(400); { const b = await page.locator('.tg-scroll').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 3); } await page.waitForTimeout(400);
  check('créneau posé au doigt, sans autre fenêtre', await page.evaluate(() => JSON.parse(localStorage.a).items.filter(i => i.title === 'Matin').length === 1) && !await page.locator('dialog[open]').count(), await page.evaluate(() => localStorage.a.slice(0, 600)));
  const java = fs.readFileSync(new URL('../android/java/io/github/nadianven/timenote/Ecran.java', import.meta.url), 'utf8'), js = fs.readFileSync(new URL('../src/telephone.js', import.meta.url), 'utf8');
  const absent = [...new Set([...js.matchAll(/\bP\.(\w+)\(/g)].map(m => m[1]))].filter(n => !new RegExp('@JavascriptInterface public \\w+ ' + n + '\\(').test(java)); check('chaque appel de la page existe en Java', !absent.length, absent.join());
  check('aucune erreur (Android)', !errors.length, errors.join('\n')); await ctx.close();
}
await browser.close(); server.close(); console.log(`${ok} réussis, ${ko} ratés`); process.exit(ko ? 1 : 0);

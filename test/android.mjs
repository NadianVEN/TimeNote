// La vraie application sur un Android virtuel déjà démarré (adb dans le PATH) : node test/android.mjs <apk d'essai d'une version plus ancienne> <dossier des captures> <apk public signé avec la même clé> <apk d'essai de la même version que lui>
import { _android } from 'playwright-core'; import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const [apk, out, pub, next] = process.argv.slice(2), PKG = 'io.github.nadianven.timenote'; fs.mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 27 }), sh = c => adb('shell', c).toString().trim(), sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const check = (n, c, x = '') => { c ? ok++ : ko++; console.log(c ? 'ok   ' : 'RATÉ ', n, c ? '' : String(x).slice(0, 1500)); };
const shot = n => fs.writeFileSync(path.join(out, n + '.png'), adb('exec-out', 'screencap', '-p'));
const until = async (f, s = 20) => { for (let i = 0; i < s * 2; i++) { try { const r = await f(); if (r) return r; } catch { /* pas encore */ } await sleep(500); } return false; };
const screen = () => { sh('uiautomator dump /sdcard/u.xml'); return sh('cat /sdcard/u.xml'); };
const spot = (xml, re) => { for (const m of xml.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)) if (re.test(m[1]) || re.test(m[2])) return [(+m[3] + +m[5]) >> 1, (+m[4] + +m[6]) >> 1]; };
const press = async (re, s = 15) => { const p = await until(() => spot(screen(), re), s); if (p) sh(`input tap ${p[0]} ${p[1]}`); return !!p; };
const front = () => /(?:topResumedActivity|mResumedActivity|ResumedActivity).*?u0 (\S+)/.exec(sh('dumpsys activity activities'))?.[1] || '';
const notes = () => sh('dumpsys notification --noredact').split('NotificationRecord(').filter(x => x.includes('pkg=' + PKG)).join('\n');
const clock = async s => { sh(`cmd alarm set-time ${Date.parse(s + '+01:00')}`); await sleep(1500); };
const open = () => sh(`am start -W -n ${PKG}/.Ecran`), shade = on => sh('cmd statusbar ' + (on ? 'expand-notifications' : 'collapse'));
// Le journal est vidé par un redémarrage : à lire avant et après. Android demande une icône de page web que l'application n'a pas : sans effet. « UiAutomation » : l'outil d'Android qui lit l'écran pour cet essai, pas l'application.
const noCrash = n => { const l = sh('logcat -d').split('\n').filter(l => /FATAL EXCEPTION|TimeNote:|AndroidRuntime.*nadianven/.test(l) && !/favicon\.ico|FATAL EXCEPTION: UiAutomation$|fichier abîmé|recherche de mise à jour : java\.net\.ConnectException/.test(l)); check(n, !l.length, l.join('\n')); };

const sdk = +sh('getprop ro.build.version.sdk'), engine = parseInt(/\(com[^,]+, (\d+)/.exec(sh('dumpsys webviewupdate'))?.[1]); console.log('Android', sdk, 'moteur web', engine);
// Droits complets et heure de Paris : à refaire après un redémarrage. Android 15 refuse « adb root » tant qu'il n'est pas tout à fait prêt.
const ready = async () => { if (!await until(async () => { if (sh('id -u') === '0') return true; adb('root'); await sleep(3000); adb('wait-for-device'); return sh('id -u') === '0'; }, 60)) throw new Error('adb root refusé'); sh('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Europe/Paris'); await until(() => sh('date +%Z') !== 'GMT', 10); console.log('fuseau', sh('getprop persist.sys.timezone; date')); };
await ready(); const device = (await _android.devices()).find(d => d.serial() === (process.env.ANDROID_SERIAL || d.serial())); // après « adb root », qui coupe la liaison
adb('install', '-r', apk); const version = () => /versionName=(\S+)/.exec(sh('dumpsys package ' + PKG))?.[1]; console.log('installée :', version());
try { sh('logcat -c'); } catch { /* Android 8 refuse parfois : journal gardé */ } open(); await sleep(5000); shot('1-ouverture');
// Mise à jour : cet ordinateur joue le rôle de GitHub, la version suivante s'installe par-dessus et garde tout. « ask » demande l'installation dans TimeNote.
const app = c => sh(`run-as ${PKG} ${c} || true`), agenda = () => app('cat files/agenda.json');
const update = async ask => {
  const file = fs.readFileSync(next), v = /(\d+\.\d+\.\d+)-essai\.apk$/.exec(next)[1], code = v.split('.').reduce((n, x) => n * 100 + +x, 0), before = version(), kept = agenda(), job = n => sh(`cmd jobscheduler run -f ${PKG} ${n} || true`);
  const got = () => +/"prete" value="(\d+)"/.exec(app('cat shared_prefs/maj.xml'))?.[1] || 0; let digest = 'sha256:00', asked = 0;
  const web = http.createServer((q, r) => { if (q.url === '/latest') return asked++, r.end(JSON.stringify({ tag_name: 'v' + v, assets: [{ name: `TimeNote-${v}-android.apk`, digest }] })); if (q.url === `/v${v}/TimeNote-${v}-android.apk`) return r.end(file); r.statusCode = 404; r.end(); }).listen(0, '127.0.0.1'); await until(() => web.address());
  adb('reverse', 'tcp:8765', 'tcp:' + web.address().port); sh(`appops set ${PKG} REQUEST_INSTALL_PACKAGES allow`);
  job(1); check('recherche en arrière-plan', await until(() => asked, 20)); await sleep(2000); check('fichier abîmé refusé', !got(), got());
  digest = 'sha256:' + createHash('sha256').update(file).digest('hex'); job(1); check('mise à jour téléchargée', await until(() => got() === code, 20), got());
  if (sdk >= 31) { sh('input keyevent HOME'); await sleep(2000); job(2); } // la nuit, téléphone au repos : rien à toucher
  else { await ask(); await sleep(3000); shot('11-maj-question'); check('accord demandé par Android', await until(() => /packageinstaller/i.test(front()), 10) && await press(/^(install|update|installer|mettre à jour)$/i)); }
  check(`mise à jour installée : ${before} → ${v}`, await until(() => version() === v, 40) && before !== v, version()); await sleep(3000); check('rendez-vous gardés', kept && agenda() === kept, agenda()); web.close();
};
if (engine < 123) { // vieux moteur : un message, pas une page blanche ni un plantage
  check('message de mise à jour', /WebView/.test(screen())); 
  // L'agenda ne s'affiche pas, mais les mises à jour doivent arriver quand même : elles peuvent corriger ce problème
  if (next) { app(`sh -c 'mkdir -p files; echo "{\\"items\\":[]}" > files/agenda.json'`); await update(async () => { sh('am force-stop ' + PKG); app(`sed -i 's#</map>#<boolean name="demande" value="true" /></map>#' shared_prefs/maj.xml`); open(); }); open(); await sleep(2000); shot('12-maj-faite'); }
  check('aucun plantage', !/FATAL EXCEPTION/.test(sh('logcat -d'))); console.log(`${ok} réussis, ${ko} ratés`); await device.close(); process.exit(ko ? 1 : 0);
}
const page = async () => (await device.webView({ pkg: PKG }, { timeout: 30000 })).page();
let p = await page(); await p.waitForSelector('#q');
const saved = async () => JSON.parse(await p.evaluate(() => Pont.lire()) || '{"items":[]}').items;
const add = async t => { await p.fill('#q', t); await p.press('#q', 'Enter'); await sleep(800); };
check("l'agenda s'affiche", await p.locator('#main').isVisible()); // Seules les mises à jour vont sur Internet, jamais la page qui contient les rendez-vous
check('Internet coupé pour la page', await p.evaluate(async () => { const non = (e, bon) => new Promise(r => { e[bon] = () => r(false); e.onerror = () => r(true); setTimeout(() => r(true), 5000); }), i = new Image(), t = non(i, 'onload'); i.src = 'https://github.com/favicon.ico?' + Date.now(); let w = true; try { w = await non(new WebSocket('wss://echo.websocket.org'), 'onopen'); } catch { /* refusé */ } return await t && w && await fetch('https://example.com', { mode: 'no-cors' }).then(() => false, () => true); }));
check('page sous la barre du haut', await p.evaluate(() => innerHeight < screen.height - 20), await p.evaluate(() => innerHeight + '/' + screen.height));

await clock('2027-03-10T10:00:00'); await p.reload(); await p.waitForSelector('#q');
await add('tâche appeler Paul demain 9h rappel 30 min avant');
if (sdk >= 33) { check('demande pour les notifications', await until(() => /permission/i.test(front()), 8), front()); shot('2-permission'); check('autorisées', await press(/^(Allow|Autoriser)$/)); await sleep(1000); }
check('enregistré dans le téléphone', (await saved()).length === 1); check('fichier écrit', /agenda\.json/.test(sh(`ls /data/data/${PKG}/files`)));
check('alarme réglée', sh('dumpsys alarm').includes(PKG + '/.Recepteur') || sh('dumpsys alarm').includes(PKG));

// Application fermée : le rappel doit sonner quand même
const closed = async () => { sh('input keyevent HOME'); await sleep(1500); return until(() => { const id = sh(`pidof ${PKG} || true`); if (id) sh('kill -9 ' + id); return !id; }, 10); }; // comme Android quand il manque de mémoire
check('application fermée', await closed()); await clock('2027-03-11T08:29:50');
check("rien avant l'heure", !/appeler Paul/i.test(notes())); check('rappel annoncé, application fermée', await until(() => /appeler Paul/i.test(notes()), 40), notes());
shade(true); check('rappel visible à l’écran', await until(() => /appeler Paul/i.test(screen()), 15)); await sleep(1000); shot('3-rappel'); check('texte du rappel', /Aujourd.hui à 09:00/.test(notes()), notes().slice(0, 1500));
let xml = screen(); if (!spot(xml, /^10 min$/i)) { await press(/^(Expand|Développer)/i, 5); }
check('« 10 min »', await press(/^10 min$/i)); await sleep(1500); check('rappel retiré', !/appeler Paul/i.test(notes())); shade(false);
await clock('2027-03-11T08:41:30'); check('rappel revenu 10 min après', await until(() => /appeler Paul/i.test(notes()), 40), notes());
shade(true); await sleep(1500); if (!spot(screen(), /^(Fait|FAIT)$/)) await press(/^(Expand|Développer)/i, 5); check('« Fait »', await press(/^fait$/i)); await sleep(1500); shade(false);
open(); await sleep(3000); p = await page(); await p.waitForSelector('#q'); check('tâche cochée dans l\'agenda', await until(async () => (await saved())[0].done, 10), JSON.stringify(await saved()));

// Toucher le rappel ouvre la fiche ; retour la ferme, puis quitte
await add('dentiste demain 15h rappel 1 h avant'); check('fermée une deuxième fois', await closed()); await clock('2027-03-12T14:00:20'); check('deuxième rappel', await until(() => /dentiste/i.test(notes()), 40), notes());
shade(true); await sleep(1500); check('toucher le rappel', await press(/dentiste/i)); await sleep(5000); p = await page(); check('la fiche est ouverte', await until(() => p.locator('dialog[open]').count(), 10)); shot('4-fiche');
check('boutons de la fiche entiers', await p.evaluate(() => { const d = document.querySelector('dialog[open]').getBoundingClientRect(); return [...document.querySelectorAll('dialog[open] .foot .btn')].every(e => e.getBoundingClientRect().right < d.right - 8); }));
sh('input keyevent BACK'); await sleep(1000); check('retour ferme la fiche', !await p.locator('dialog[open]').count() && front().includes(PKG), front()); sh('input keyevent BACK'); await sleep(1500); check('retour quitte', !front().includes(PKG), front());

// Raccourci, clavier, sombre, image, fichiers
sh(`am start -a ${PKG}.AJOUTER -n ${PKG}/.Ecran`); await sleep(2500); check('raccourci « Ajouter »', await until(() => p.evaluate(() => document.activeElement?.id === 'q'), 8), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 200))); shot('5-ajouter'); await p.evaluate(() => retour()); await sleep(500);
const high = await p.evaluate(() => innerHeight), b = await p.locator('#q').boundingBox(), ratio = await p.evaluate(() => devicePixelRatio), top = await p.evaluate(() => screen.height * devicePixelRatio) - high * ratio;
sh(`input tap ${Math.round((b.x + b.width / 2) * ratio)} ${Math.round((b.y + b.height / 2) * ratio + Math.min(top, 60 * ratio) / 2)}`); await sleep(2500); shot('6-clavier'); console.log('hauteur', high, 'avec clavier', await p.evaluate(() => innerHeight)); if (/mInputShown=true/.test(sh('dumpsys input_method'))) sh('input keyevent BACK'); await sleep(1000);
sh('cmd uimode night yes'); await sleep(2500); const paper = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor), light = c => Math.min(...c.match(/[\d.]+/g).slice(0, 3).map(Number)) > 200;
const deep = await paper(); check('sombre suivi', !light(deep), deep + ' ' + sh('cmd uimode night')); shot('7-sombre'); sh('cmd uimode night no'); await sleep(2500); check('retour au clair', light(await paper()), await paper());
await p.locator('#share').click(); await sleep(1500); await p.locator('dialog button', { hasText: "Envoyer l'image" }).click(); await sleep(4000); shot('8-envoi'); check("choix de l'application pour envoyer", /chooser|resolver|intentresolver/i.test(front()), front()); sh('input keyevent BACK'); await sleep(1500); await p.evaluate(() => { while (retour()); });
await p.locator('#settings').click(); await p.locator('dialog button', { hasText: 'Créer une sauvegarde' }).click(); await sleep(3000); shot('9-sauvegarde'); check('enregistrer le fichier', await press(/^(save|enregistrer)$/i)); await sleep(3000);
const file = sh('ls /sdcard/Download /sdcard/Documents 2>/dev/null | grep Sauvegarde || true'), found = file && sh(`cat "/sdcard/Download/${file}" 2>/dev/null || cat "/sdcard/Documents/${file}"`); check('sauvegarde complète', found && JSON.parse(found).items.length === 2, file);

// Arrière-plan : décor de saison, puis une image choisie dans le téléphone (assez lourde pour passer en plusieurs morceaux)
const back = () => p.evaluate(() => { document.querySelector('dialog[open]')?.close(); }), fond = () => p.evaluate(() => (document.documentElement.dataset.fond || 'aucun') + ' ' + [...document.querySelectorAll('#fond > *')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.tagName).join());
const pixels = () => p.evaluate(() => { const c = document.querySelector('#fond canvas:last-child'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < x.length; i += 40) s = (s * 31 + x[i] + x[i + 3]) | 0; return s; });
await back(); await p.locator('#settings').click(); await p.locator('.themes [data-k=noel]').click(); check('décor de Noël', await until(async () => await fond() === 'neige CANVAS,CANVAS', 8), await fond());
const still = await pixels(); await sleep(600); check('la neige tombe', still !== await pixels()); await back(); await sleep(500); shot('10-noel');
await p.locator('#settings').click(); await p.locator('.fonds [data-k=image]').click(); await sleep(4000); shot('10-choix-image'); check("choix de l'image dans le téléphone", /documentsui|picker/i.test(front()), front());
sh('input keyevent BACK'); if (!await until(() => front().includes(PKG), 5)) sh('input keyevent BACK'); await sleep(1500); check('choix annulé : rien ne change', front().includes(PKG) && await fond() === 'neige CANVAS,CANVAS', front() + ' ' + await fond());
const weight = await p.evaluate(async () => { // le fichier est remis à la page comme le fait Android après le choix
  const c = document.createElement('canvas'); c.width = 900; c.height = 1000; const x = c.getContext('2d'), d = x.createImageData(900, 1000); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 40 + Math.random() * 60; d.data[i + 1] = 90 + i / 40000 + Math.random() * 40; d.data[i + 2] = 160 + Math.random() * 40; d.data[i + 3] = 255; } x.putImageData(d, 0, 0);
  const b = await new Promise(r => c.toBlob(r, 'image/png')), click = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { HTMLInputElement.prototype.click = click; const t = new DataTransfer(); t.items.add(new File([b], 'image.png', { type: 'image/png' })); this.files = t.files; this.onchange(); };
  window.empreinte = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].map(n => n.toString(16).padStart(2, '0')).join(''); return b.size; });
await p.locator('.fonds [data-k=image]').click(); const seen = await until(async () => await fond() === 'image IMG', 20); check(`image en arrière-plan (${weight} octets)`, seen && weight > 1e6, await fond());
check('image entière dans le téléphone', app('sha256sum files/fond').startsWith(await p.evaluate(() => window.empreinte)), app('ls -l files')); check("l'image n'est pas dans l'agenda", agenda().length < 20000, agenda().length);
await p.locator('.themes [data-k=light]').click(); await back(); await sleep(800); shot('10-image');

// Tout reste après un arrêt forcé, et les rappels survivent à un redémarrage du téléphone
await add('réunion demain 11h rappel 10 min avant'); sh('am force-stop ' + PKG); open(); await sleep(3000); p = await page(); await p.waitForSelector('#q'); check('tout est là après un arrêt forcé', (await saved()).length === 3); check('image retrouvée après un arrêt forcé', await until(async () => await fond() === 'image IMG', 10), await fond());

if (next) {
  const kept = JSON.stringify(await saved());
  await update(async () => { open(); await sleep(2000); p = await page(); shot('10-maj-bandeau'); check('bandeau « Installer »', await until(() => p.locator('#notice button', { hasText: 'Installer' }).click({ timeout: 1000 }).then(() => true), 10)); });
  open(); await sleep(3000); p = await page(); await p.waitForSelector('#q'); check('agenda intact après la mise à jour', JSON.stringify(await saved()) === kept, JSON.stringify(await saved())); check('image gardée après la mise à jour', await until(async () => await fond() === 'image IMG', 10), await fond()); check('plus rien à installer', !JSON.parse(await p.evaluate(() => Pont.maj())).prete); shot('12-maj-faite');
}
noCrash('aucun plantage avant le redémarrage'); await closed(); await device.close(); adb('reboot'); await sleep(8000); adb('wait-for-device'); await until(() => sh('getprop sys.boot_completed') === '1', 180); await sleep(20000); await ready(); sh('input keyevent 82'); await sleep(3000);
await clock('2027-03-13T10:50:10'); check('rappel après un redémarrage', await until(() => /réunion/i.test(notes()), 60), sh(`dumpsys alarm | grep -A4 ${PKG} | head -20 || true`));

// La version publique (sans les outils d'essai), installée par-dessus comme une mise à jour : elle s'ouvre et garde tout
if (pub) {
  await closed(); adb('install', '-r', pub); check('version publique : sans outils d’essai', !/DEBUGGABLE/.test(sh('dumpsys package ' + PKG)));
  open(); check('version publique : ouverte avec les rendez-vous', await until(() => screen().split('<node').some(n => n.includes(PKG) && /réunion/i.test(n)), 30), screen()); shot('13-version-publique');
}
noCrash('aucun plantage après');
console.log(`${ok} réussis, ${ko} ratés`); process.exit(ko ? 1 : 0);

import { app, BrowserWindow, Tray, Menu, ipcMain, dialog, screen, nativeTheme, powerMonitor, shell, session, clipboard, ClipboardItem } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clean, THEMES } from './src/lib/model.js';
import { nowMs, toMs, toDay, DAY, HOUR, MIN } from './src/lib/dates.js';
import { dueReminders, occurrences, toggleDone } from './src/lib/recur.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = pathToFileURL(path.join(HERE, 'src') + path.sep).href;
const LINUX = process.platform === 'linux';
// Les données vivent à côté du programme (sous Linux : dans le dossier personnel, ~/.local/share/TimeNote), jamais dedans : le mettre à jour n'y touche pas.
const xdg = process.env.XDG_DATA_HOME, home = path.join(xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), '.local', 'share'), 'TimeNote');
const DATA = process.env.AGENDA_DATA || (!app.isPackaged ? path.join(HERE, '.donnees') : LINUX ? home : path.join(path.dirname(process.execPath), '..', 'Données'));
const FILE = path.join(DATA, 'agenda.json'), REM = path.join(DATA, 'rappels.json'), BAK = path.join(DATA, 'Sauvegardes');
if (LINUX) process.umask(0o077); // sous Linux, les autres comptes de l'ordinateur ne lisent pas l'agenda
fs.mkdirSync(BAK, { recursive: true });
app.setPath('userData', path.join(DATA, 'interne'));
app.commandLine.appendSwitch('lang', 'fr');
if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.exit(); // --quit : ferme l'application déjà ouverte (menu de l'icône sous Linux)

/* ---------- Fichier ---------- */
const wait = new Int32Array(new SharedArrayBuffer(4));
function write(file, text) { // écrit à côté puis remplace : une coupure de courant ne peut pas abîmer l'agenda
  const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  for (let i = 0; ; i++) { try { fs.renameSync(tmp, file); return; } catch (e) { if (i > 8) throw e; Atomics.wait(wait, 0, 0, 40); } }
}
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const backups = () => fs.readdirSync(BAK).filter(f => /^agenda-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
function loadData() {
  if (!fs.existsSync(FILE)) return clean(null);
  const d = readJson(FILE); if (d?.items) return clean(d);
  fs.copyFileSync(FILE, path.join(DATA, `agenda-illisible-${Date.now()}.json`));
  for (const b of backups().reverse()) { const x = readJson(path.join(BAK, b)); if (x?.items) return clean(x); }
  return clean(null);
}
let data = loadData();
function saveData(d) {
  data = clean(d);
  const today = path.join(BAK, `agenda-${toDay(nowMs())}.json`);
  if (fs.existsSync(FILE) && !fs.existsSync(today) && readJson(FILE)?.items) { fs.copyFileSync(FILE, today); for (const b of backups().slice(0, -30)) fs.unlinkSync(path.join(BAK, b)); }
  write(FILE, JSON.stringify(data));
}

/* ---------- Fenêtre principale ---------- */
const themeOf = (t = data.settings.theme) => THEMES[t] || THEMES[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'];
const setTheme = t => { nativeTheme.themeSource = Object.hasOwn(THEMES, t) ? (THEMES[t][1] ? 'dark' : 'light') : 'system'; win?.setBackgroundColor(themeOf(t)[2]); rwin?.setBackgroundColor(themeOf(t)[3]); };
let win, tray, quitting = false, winReady = false, afterReady = [];
const web = { preload: path.join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, spellcheck: false };
const iconFile = path.join(HERE, 'assets', LINUX ? 'icon.png' : 'icon.ico');
function createWindow(show) {
  const st = readJson(path.join(DATA, 'fenetre.json')) || {}, area = screen.getPrimaryDisplay().workAreaSize;
  const visible = st.x != null && screen.getAllDisplays().some(d => st.x < d.bounds.x + d.bounds.width - 80 && st.x + st.width > d.bounds.x + 80 && st.y >= d.bounds.y - 10 && st.y < d.bounds.y + d.bounds.height - 80);
  win = new BrowserWindow({ width: Math.min(area.width, st.width || 1320), height: Math.min(area.height, st.height || 860), ...(visible ? { x: st.x, y: st.y } : {}), minWidth: 400, minHeight: 480, show: false, title: 'TimeNote', icon: iconFile, backgroundColor: themeOf()[2], webPreferences: web });
  // Identité de la fenêtre pour la barre des tâches : sans elle, Windows garde en mémoire une ancienne icône. (Pas app.setAppUserModelId : le démarrage avec Windows en dépend.)
  if (app.isPackaged && !LINUX) win.setAppDetails({ appId: 'TimeNote.Fenetre', appIconPath: process.execPath, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'TimeNote' });
  if (st.max) win.once('show', () => win.maximize());
  win.loadFile(path.join(HERE, 'src', 'index.html'));
  win.on('close', e => {
    try { write(path.join(DATA, 'fenetre.json'), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch { /* la position n'est pas essentielle */ }
    if (!quitting) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { win = null; winReady = false; });
  for (const [name, on] of [['show', true], ['restore', true], ['hide', false], ['minimize', false]]) win.on(name, () => win.webContents.send('visible', on)); // cachée, elle n'anime plus son arrière-plan
  if (show) afterReady.push(() => win.show());
}
function open(channel, arg) {
  if (!win) createWindow(true);
  const go = () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (channel) win.webContents.send(channel, arg); };
  if (winReady) go(); else afterReady.push(go);
}

/* ---------- Rappels ---------- */
// Notre propre fenêtre plutôt qu'une notification Windows : elle reste jusqu'à la réponse et ignore « Ne pas déranger ».
let rem = { last: null, pending: [], snoozed: [], ...(readJson(REM) || {}) }, rwin = null, rReady = false, ringNext = false, remSaved = '';
for (const k of ['pending', 'snoozed']) if (!Array.isArray(rem[k])) rem[k] = [];
const saveRem = () => { const { last, ...rest } = rem, s = JSON.stringify(rest); try { write(REM, JSON.stringify(rem)); remSaved = s; } catch { /* réessayé au prochain passage */ } };
const find = r => { const it = data.items.find(i => i.id === r.id); return it?.start && /^\d{4}-\d\d-\d\d$/.test(r.key) ? occurrences(it, toMs(r.key), toMs(r.key) + DAY).find(o => o.key === r.key) : null; };
function tick() {
  const now = nowMs();
  if (!Number.isFinite(rem.last) || rem.last > now + 2 * HOUR) rem.last = now;
  if (now > rem.last) {
    const add = r => { if (!rem.pending.some(p => p.id === r.id && p.key === r.key)) { rem.pending.push({ id: r.id, key: r.key }); ringNext = true; } };
    for (const o of dueReminders(data.items, Math.max(rem.last, now - 7 * DAY), now)) if (o.end > now - DAY) add({ id: o.item.id, key: o.key });
    for (const s of rem.snoozed) if (s.at <= now) add(s);
    rem.snoozed = rem.snoozed.filter(s => s.at > now); rem.last = now; saveRem();
  }
  showReminders();
}
function showReminders() {
  const list = rem.pending.map(p => ({ p, o: find(p) })).filter(x => x.o && !x.o.done).sort((a, b) => a.o.start - b.o.start);
  if (list.length !== rem.pending.length) { rem.pending = list.map(x => x.p); saveRem(); }
  if (!list.length) { rwin?.hide(); return; }
  if (!rwin) {
    rwin = new BrowserWindow({ width: 384, height: 160, show: false, frame: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Rappel', icon: iconFile, backgroundColor: themeOf()[3], webPreferences: web });
    rwin.setAlwaysOnTop(true, 'screen-saver'); rwin.loadFile(path.join(HERE, 'src', 'reminder.html'));
    rwin.on('close', e => { if (!quitting) { e.preventDefault(); rwin.hide(); } });
    return;
  }
  if (!rReady) return;
  rwin.webContents.send('reminders', { theme: data.settings.theme, ring: ringNext && data.settings.sound, list: list.map(({ o }) => ({ id: o.item.id, key: o.key, title: o.item.title, place: o.item.place, type: o.item.type, allDay: o.item.allDay, start: o.start, color: data.calendars.find(c => c.id === o.item.cal)?.color })) });
  ringNext = false;
}

/* ---------- Échanges avec les pages ---------- */
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (!e.senderFrame?.url.startsWith(SRC)) throw new Error('Origine refusée'); return fn(...a, e); });
handle('load', () => data);
handle('save', d => { saveData(d); setImmediate(tick); });
handle('ready', e => {
  if (rwin && e.sender === rwin.webContents) { rReady = true; showReminders(); return; }
  winReady = true; for (const f of afterReady.splice(0)) f();
});
handle('theme', setTheme);
handle('openFolder', () => shell.openPath(DATA));
handle('canAutostart', () => app.isPackaged);
// Linux : un fichier dans ~/.config/autostart, lu par tous les bureaux. « timenote » est le lanceur posé à côté du programme.
const autoFile = path.join(app.getPath('appData'), 'autostart', 'timenote.desktop');
function autostartLinux(v) {
  if (v === true) {
    const exe = path.join(path.dirname(process.execPath), 'timenote');
    fs.mkdirSync(path.dirname(autoFile), { recursive: true });
    fs.writeFileSync(autoFile, `[Desktop Entry]\nType=Application\nName=TimeNote\nTryExec=${exe.replace(/\\/g, '\\\\')}\nExec="${exe.replace(/["`$\\]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%')}" --hidden\nIcon=timenote\nTerminal=false\n`);
  } else if (v === false) fs.rmSync(autoFile, { force: true });
  try { return !/^(Hidden=true|X-GNOME-Autostart-enabled=false)$/m.test(fs.readFileSync(autoFile, 'utf8')); } catch { return false; }
}
handle('autostart', (v, e) => {
  if (LINUX) return autostartLinux(app.isPackaged ? v : undefined);
  const o = { args: ['--hidden'] };
  if (typeof v === 'boolean' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: v, ...o });
  return app.getLoginItemSettings(o).openAtLogin;
});
handle('exportFile', async (name, text) => {
  const r = await dialog.showSaveDialog(win, { title: 'Enregistrer', defaultPath: path.join(app.getPath('documents'), path.basename(String(name))) });
  if (r.canceled) return null; fs.writeFileSync(r.filePath, String(text)); return r.filePath;
});
/* Partage : tout passe par le presse-papiers, un fichier ou un brouillon de mail. Rien n'est envoyé d'ici. */
const PAGE = process.env.AGENDA_PAGE ?? 'https://nadianven.github.io/semaine/'; // page qui ouvre les liens (dossier page/, dépôt NadianVEN/semaine) ; vide : pas de bouton « Lien »
const png = u => { if (typeof u !== 'string' || !u.startsWith('data:image/png;base64,') || u.length > 60e6) throw new Error('Image refusée'); return Buffer.from(u.slice(22), 'base64'); };
handle('linkPage', () => PAGE);
handle('copyImage', u => clipboard.write([new ClipboardItem({ 'image/png': new Blob([png(u)], { type: 'image/png' }) })]));
handle('copyText', t => clipboard.writeText(String(t)));
handle('saveImage', async (name, u) => {
  const buf = png(u), r = await dialog.showSaveDialog(win, { title: "Enregistrer l'image", defaultPath: path.join(app.getPath('pictures'), path.basename(String(name))), filters: [{ name: 'Image', extensions: ['png'] }] });
  if (r.canceled) return null; fs.writeFileSync(r.filePath, buf); return r.filePath;
});
handle('mail', (gmail, subject, bodies) => { // Windows refuse les adresses de plus de 2 000 signes environ : on prend le premier texte qui tient
  const enc = s => encodeURIComponent(String(s).toWellFormed().replace(/\r?\n/g, '\r\n'));
  const url = b => gmail ? `https://mail.google.com/mail/?view=cm&fs=1&su=${enc(subject)}&body=${enc(b)}` : `mailto:?subject=${enc(subject)}&body=${enc(b)}`;
  return shell.openExternal(bodies.map(url).find(u => u.length <= 2000) ?? url(''));
});
handle('importFile', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Importer', properties: ['openFile'], filters: [{ name: 'Agenda ou sauvegarde', extensions: ['ics', 'json'] }] });
  if (r.canceled) return null;
  if (fs.statSync(r.filePaths[0]).size > 50e6) return { error: 'Ce fichier est trop gros (plus de 50 Mo).' };
  return { name: path.basename(r.filePaths[0]), text: fs.readFileSync(r.filePaths[0], 'utf8') };
});
// L'image d'arrière-plan : une copie dans le dossier des données, à part de l'agenda.
const FONDS = ['jpg', 'png', 'webp', 'gif', 'avif', 'mp4', 'webm'], fondFiles = () => FONDS.map(k => path.join(DATA, 'fond.' + k)).filter(f => fs.existsSync(f));
handle('fond', () => { const f = fondFiles()[0]; return f ? fs.readFileSync(f) : null; });
handle('pickFond', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choisir une image', properties: ['openFile'], filters: [{ name: 'Images et vidéos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'mp4', 'webm'] }] });
  if (r.canceled) return null;
  if (fs.statSync(r.filePaths[0]).size > 50e6) return { error: 'Ce fichier est trop gros (plus de 50 Mo).' };
  return { data: fs.readFileSync(r.filePaths[0]) };
});
handle('keepFond', (kind, bytes) => {
  if (!FONDS.includes(kind) || !(bytes instanceof Uint8Array) || bytes.length > 50e6) throw new Error('image refusée');
  const file = path.join(DATA, 'fond.' + kind); write(file, bytes); for (const f of fondFiles()) if (f !== file) fs.unlinkSync(f);
});
handle('reminderSize', h => {
  if (!rwin || !Number.isFinite(h) || h < 20 || !rem.pending.length) return;
  const a = screen.getPrimaryDisplay().workArea, H = Math.min(Math.round(h), a.height - 32);
  rwin.setBounds({ x: a.x + a.width - 384 - 16, y: a.y + a.height - H - 16, width: 384, height: H }); if (!rwin.isVisible()) rwin.showInactive();
});
handle('reminderAct', (id, key, act) => {
  const r = { id: String(id), key: String(key) }, o = find(r);
  rem.pending = rem.pending.filter(p => p.id !== r.id || p.key !== r.key);
  const m = /^snooze(10|60)$/.exec(act); if (m) rem.snoozed.push({ ...r, at: nowMs() + +m[1] * MIN });
  if (act === 'done' && o && !o.done) { saveData({ ...data, items: toggleDone(data.items, o) }); win?.webContents.send('changed', data); }
  if (act === 'open') open('open', r);
  saveRem(); showReminders();
});

/* ---------- Démarrage ---------- */
app.on('second-instance', (_e, argv) => argv.includes('--quit') ? app.quit() : open());
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => {});
app.on('web-contents-created', (_e, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', e => e.preventDefault()); });
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  setTheme(data.settings.theme);
  createWindow(!process.argv.includes('--hidden'));
  tray = new Tray(iconFile); tray.setToolTip('TimeNote'); tray.on('click', () => open());
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Ouvrir', click: () => open() }, { label: 'Ajouter', click: () => open('add') }, { type: 'separator' }, { label: 'Quitter (coupe les rappels)', click: () => app.quit() }]));
  tick(); setInterval(tick, 10000); powerMonitor.on('resume', tick); powerMonitor.on('unlock-screen', tick);
});

// Sur téléphone, ce fichier rend les services du programme de bureau (main.js) : ranger l'agenda, prévenir, exporter, envoyer.
// Deux cas : l'application Android (window.Pont, écrit en Java) et la page web de l'iPhone. Sur ordinateur, il ne fait rien.
import { clean, THEMES } from './lib/model.js';
import { nowMs, toMs, toDay, startOfDay, DAY, MIN } from './lib/dates.js';
import { dueReminders, expand, occurrences, toggleDone, triggerBase } from './lib/recur.js';

const P = window.Pont, listeners = {}, KEEP = 30, MAX = 50 * 1024 * 1024;
const fire = (name, x) => { for (const f of listeners[name] || []) f(x); };
const base64 = async blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const png = url => { const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(url); if (!m) throw new Error('image attendue'); return new Blob([Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))], { type: 'image/png' }); };
const find = (data, { id, key }) => { const it = data.items.find(i => i.id === id); return it?.start && occurrences(it, toMs(key), toMs(key) + DAY).find(o => o.key === key); };

function pickFile() {
  return new Promise(ok => {
    const i = document.createElement('input'); i.type = 'file'; // pas de filtre : les téléphones connaissent mal .ics et le grisent
    i.onchange = async () => { const f = i.files[0]; try { ok(!f ? null : f.size > MAX ? { error: 'Ce fichier est trop gros (plus de 50 Mo).' } : { name: f.name, text: await f.text() }); } catch { ok({ error: "Ce fichier n'a pas pu être lu." }); } };
    i.oncancel = () => ok(null); i.click();
  });
}

const pickFond = () => new Promise(ok => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,video/mp4,video/webm,video/quicktime';
  i.onchange = async () => { const f = i.files[0]; try { ok(!f ? null : f.size > MAX ? { error: 'Ce fichier est trop gros (plus de 50 Mo).' } : { data: await f.arrayBuffer() }); } catch { ok({ error: "Ce fichier n'a pas pu être lu." }); } };
  i.oncancel = () => ok(null); i.click();
});

let data = null;
const common = {
  phone: true, linux: false, load: null,
  importFile: pickFile, pickFond, openFolder() {}, autostart: async () => false, canAutostart: async () => false,
  linkPage: async () => 'https://nadianven.github.io/semaine/',
  on(name, fn) { (listeners[name] ||= []).push(fn); }
};

/* ---------- Android : les fichiers et les rappels sont tenus par l'application ---------- */
function android() {
  let filed = null;
  // Prochains rappels, à l'heure du mur : Android les annonce même quand TimeNote est fermé.
  const plan = () => {
    const now = nowMs(), list = [];
    for (const o of expand(data.items.filter(i => i.start && i.reminders?.length), now - DAY, now + 400 * DAY)) {
      if (!o.done) for (const r of o.item.reminders) { const at = triggerBase(o) - r * MIN; if (at > now - DAY) list.push({ at, end: o.end, id: o.item.id, key: o.key, title: o.item.title, place: o.item.place || '', start: o.start, allDay: !!o.item.allDay, task: o.item.type === 'task' }); }
    }
    P.planifier(JSON.stringify({ sound: data.settings.sound, list: list.sort((a, b) => a.at - b.at).slice(0, 1000) }));
  };
  const write = d => { data = d; if (!P.ecrire(JSON.stringify(d), toDay(nowMs()))) throw new Error('écriture refusée'); plan(); };
  // Ce qui s'est passé hors de l'écran : bouton d'un rappel, raccourci, fin d'un export.
  const events = () => {
    for (const e of JSON.parse(P.evenements())) {
      if (e.type === 'done') { const o = find(data, e); if (o && !o.done) { write({ ...data, items: toggleDone(data.items, o) }); fire('changed', data); } }
      else if (e.type === 'file') { filed?.(e.ok); filed = null; }
      else fire(e.type, e);
    }
    fire('retour');
  };
  const file = (name, mime, b64) => new Promise(ok => { filed?.(null); filed = r => ok(r ? name : null); P.enregistrer(name, mime, b64); });
  return {
    ...common, android: true,
    async load() { const t = P.lire(); return data = clean(t ? JSON.parse(t) : null); },
    async save(d) { write(d); },
    exportFile: async (name, text) => file(name, name.endsWith('.ics') ? 'text/calendar' : 'application/json', await base64(new Blob([text]))),
    saveImage: async (name, url) => file(name, 'image/png', await base64(png(url))),
    async shareImage(name, url) { P.partager(name, await base64(png(url))); return true; },
    async shareText(text) { P.partagerTexte(text); return true; },
    async copyText(t) { P.copier(t); },
    paint(color, dark) { P.couleur(color, dark); },
    async fond() { const r = P.aFond() && await fetch('fond'); return r && r.ok ? r.arrayBuffer() : null; },
    async keepFond(kind, bytes) { const step = 768 * 1024; for (let i = 0; i < bytes.length; i += step) if (!P.fond(await base64(new Blob([bytes.subarray(i, i + step)])), i === 0, i + step >= bytes.length)) throw new Error('écriture refusée'); },
    blocked: () => P.bloque(), allow() { P.autoriser(); },
    maj: { etat: () => JSON.parse(P.maj()), auto(on) { P.majAuto(on); }, chercher() { P.majChercher(); }, installer() { P.majInstaller(); } },
    ready() { window.pont = events; plan(); events(); }
  };
}

/* ---------- Page web (iPhone) : tout reste dans le navigateur ---------- */
function web() {
  let last = nowMs(), base;
  const other = 'BroadcastChannel' in window ? new BroadcastChannel('timenote') : null;
  const db = () => base ||= new Promise((ok, no) => { const r = indexedDB.open('timenote', 1); r.onupgradeneeded = () => r.result.createObjectStore('agenda'); r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; no(r.error); }; });
  const run = async (mode, fn) => { const t = (await db()).transaction('agenda', mode), out = fn(t.objectStore('agenda')); return new Promise((ok, no) => { t.oncomplete = () => ok(out?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const copies = async () => (await run('readonly', s => s.getAllKeys())).filter(k => /^copie-/.test(k)).sort();
  const read = async key => { const t = await run('readonly', s => s.get(key)); if (t) return JSON.parse(t); };
  async function load() {
    try { const d = await read('agenda'); if (d) return data = clean(d); } catch { /* illisible : on repart de la dernière copie */ }
    for (const k of (await copies()).reverse()) try { const d = await read(k); if (d) return data = clean(d); } catch { /* copie suivante */ }
    return data = clean(null);
  }
  const given = async (file, name) => {
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return name; } catch (e) { if (e.name === 'AbortError') return null; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return name;
  };
  // Une page web ne peut pas sonner quand elle est fermée : les rappels passent à l'écran, y compris ceux manqués depuis la veille.
  const tick = () => {
    const now = nowMs(), from = Math.max(last, now - DAY); if (now <= last) return;
    const due = dueReminders(data.items, from, now).filter(o => o.end > now - DAY); last = now; try { localStorage.setItem('rappels', now); } catch { /* sans gravité */ }
    if (due.length) fire('remind', due);
  };
  return {
    ...common, install: navigator.standalone === false, load,
    async save(d) {
      const text = JSON.stringify(d), key = 'copie-' + toDay(startOfDay(nowMs())), old = await copies();
      const prev = old.includes(key) ? null : await run('readonly', s => s.get('agenda'));
      await run('readwrite', s => { s.put(text, 'agenda'); if (prev) { s.put(prev, key); for (const k of old.slice(0, Math.max(0, old.length + 1 - KEEP))) s.delete(k); } });
      data = d; other?.postMessage(1);
    },
    exportFile: (name, text) => given(new File([text], name, { type: name.endsWith('.ics') ? 'text/calendar' : 'application/json' }), name),
    saveImage: null,
    shareImage: async (name, url) => !!await given(new File([png(url)], name, { type: 'image/png' }), name),
    async shareText(text) { if (navigator.share) { try { await navigator.share({ text }); return true; } catch (e) { if (e.name === 'AbortError') return false; } } await navigator.clipboard.writeText(text); return true; },
    copyText: t => navigator.clipboard.writeText(t),
    fond: () => run('readonly', s => s.get('fond')),
    keepFond: (kind, bytes) => run('readwrite', s => { s.put(bytes, 'fond'); }),
    paint(color) { document.querySelector('meta[name="theme-color"]').content = color; },
    ready() {
      last = +localStorage.getItem('rappels') || nowMs(); tick(); setInterval(tick, 15000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
      other?.addEventListener('message', async () => fire('changed', await load())); // TimeNote ouvert deux fois
      navigator.storage?.persist?.(); navigator.serviceWorker?.register('sw.js').catch(() => {});
    }
  };
}

if (!window.agenda) {
  const api = window.agenda = P ? android() : web();
  document.documentElement.classList.add('phone');
  const system = matchMedia('(prefers-color-scheme: dark)');
  // Android change de thème sans prévenir la page : c'est l'application qui le dit (Ecran.java), et la page le suit sans se recharger.
  const dark = () => P ? P.nuit() : system.matches, again = () => { if (data) api.theme(data.settings.theme); };
  api.theme = async k => { const name = THEMES[k] ? k : dark() ? 'dark' : 'light', [, deep, desk] = THEMES[name] || [, name === 'dark']; if (P) document.documentElement.style.colorScheme = THEMES[k] ? '' : name; api.paint(desk || getComputedStyle(document.body).backgroundColor, !!deep); };
  if (P) window.theme = again; else system.addEventListener('change', again);
}

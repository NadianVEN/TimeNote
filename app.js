import { S, h, icon, api, toast, commit, undo, redo, setSetting, visible, save } from './state.js';
import { DAY, HOUR, MIN, MOIS, JOURS, nowMs, startOfDay, startOfWeek, startOfMonth, addMonths, ymd, toDay, toMs, fmtTime, fmtDay, fmtDuration, weekNumber, weekday, cap } from './lib/dates.js';
import { expand, uid, span, describeRule, describeReminder, occurrences } from './lib/recur.js';
import { COLORS, THEMES, FONDS, clean } from './lib/model.js';
import { parse } from './lib/parse.js';
import { toIcs, fromIcs } from './lib/ics.js';
import { renderTime, renderMonth, renderList, renderSearch, weekDays, startDrag, check, overdue, goDay } from './views.js';
import { openEditor, blank, addItem, ensureReminder, dialog, confirmBox } from './editor.js';
import { renderShifts, stopStamp } from './shifts.js';
import { openNews } from './nouveautes.js';
import { renderFond, thumb, chooseFond } from './fond.js';
import { openShare } from './partage.js';

const $ = id => document.getElementById(id);
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const narrow = matchMedia('(max-width: 860px)');
for (const [id, name] of [['addcal', 'plus'], ['toggle', 'menu'], ['quickicon', 'plus'], ['searchicon', 'search'], ['settings', 'gear'], ['share', 'share'], ['prev', 'prev'], ['next', 'next']]) $(id).append(icon(name));

/* ---------- Affichage ---------- */
function heading() {
  const c = S.ui.cursor, [y, m] = ymd(c), v = S.ui.view;
  if (S.ui.query) return ['Recherche', `« ${S.ui.query} »`];
  if (v === 'month') return [cap(MOIS[m]) + ' ' + y, ''];
  if (v === 'day') return [cap(fmtDay(c, { year: true })), 'semaine ' + weekNumber(c)];
  if (v === 'list') return [c === startOfDay(nowMs()) ? 'À venir' : 'À partir du ' + fmtDay(c, { year: true }), ''];
  const d = weekDays(), [y2, m2] = ymd(d.at(-1)), [y1, m1] = ymd(d[0]);
  return [m1 === m2 ? cap(MOIS[m1]) + ' ' + y1 : `${cap(MOIS[m1])}${y1 !== y2 ? ' ' + y1 : ''} – ${MOIS[m2]} ${y2}`, 'semaine ' + weekNumber(d[0])];
}
S.render = () => {
  document.documentElement.dataset.theme = S.data.settings.theme; if (api.phone) api.theme(S.data.settings.theme); renderFond();
  renderShifts();
  const [t, s] = heading(); $('title').textContent = t; $('sub').textContent = s; document.title = 'TimeNote';
  for (const b of $('views').children) b.setAttribute('aria-pressed', String(!S.ui.query && b.dataset.v === S.ui.view));
  document.body.classList.toggle('noside', !S.data.settings.side);
  if (S.ui.query) renderSearch(); else if (S.ui.view === 'month') renderMonth(); else if (S.ui.view === 'list') renderList(); else renderTime();
  renderSide(); renderNotice();
};
let miniMonth = null;
function renderSide() {
  const base = startOfMonth(miniMonth ?? S.ui.cursor), [y, m] = ymd(base), a = startOfWeek(base), today = startOfDay(nowMs());
  const busy = new Set(); for (const o of expand(visible(), a, a + 42 * DAY)) for (let d = Math.max(a, startOfDay(o.start)); d < Math.max(o.end, o.start + 1) && d < a + 42 * DAY; d += DAY) busy.add(d);
  const range = S.ui.view === 'week' ? weekDays() : S.ui.view === 'day' ? [S.ui.cursor] : [], go = n => { miniMonth = addMonths(base, n); renderSide(); };
  $('mini').replaceChildren(
    h('div', { class: 'sh' }, h('h2', {}, `${cap(MOIS[m])} ${y}`), h('button', { type: 'button', class: 'ib', 'aria-label': 'Mois précédent', onclick: () => go(-1) }, icon('prev')), h('button', { type: 'button', class: 'ib', 'aria-label': 'Mois suivant', onclick: () => go(1) }, icon('next'))),
    h('div', { class: 'mg' }, JOURS.map(j => h('span', { title: j }, j[0].toUpperCase())), Array.from({ length: 42 }, (_, i) => { const d = a + i * DAY, inR = range.includes(d);
      return h('button', { type: 'button', class: `${ymd(d)[1] !== m ? 'out ' : ''}${d === today ? 'today ' : ''}${inR ? 'in ' : ''}${busy.has(d) ? 'busy' : ''}`, 'aria-label': fmtDay(d), onclick() { S.ui.cursor = d; clearSearch(); closeSide(); S.render(); } }, String(ymd(d)[2])); })));
  $('cals').replaceChildren(...S.data.calendars.map(c => h('li', { style: { '--c': COLORS[c.color] } },
    h('button', { type: 'button', class: 'calrow' + (c.hidden ? ' off' : ''), role: 'checkbox', 'aria-checked': String(!c.hidden), onclick() { S.data = { ...S.data, calendars: S.data.calendars.map(x => x.id === c.id ? { ...x, hidden: !x.hidden } : x) }; save(); S.render(); } }, h('i', { class: 'box' }, icon('check')), h('span', {}, c.name)),
    h('button', { type: 'button', class: 'ib', 'aria-label': `Modifier l'agenda ${c.name}`, title: 'Modifier', onclick: () => editCal(c) }, icon('pen')))));
  const mk = i => ({ item: i, key: '', start: 0, end: 0, done: i.done }), notes = visible().filter(i => !i.start), todo = notes.filter(i => !i.done), done = notes.filter(i => i.done), late = overdue();
  const row = o => { const li = h('li', { class: 'trow' + (o.done ? ' done' : ''), style: { '--c': COLORS[S.data.calendars.find(c => c.id === o.item.cal).color] }, title: o.item.start ? '' : api.phone ? '' : "Glissez cette tâche dans l'agenda pour lui donner une date" }, check(o), h('button', { type: 'button', onclick: () => openEditor(o) }, h('span', {}, o.item.title), o.item.start && h('small', {}, fmtDay(o.start, { today })))); if (!o.done) li.addEventListener('pointerdown', e => startDrag(e, o, 'side')); return li; };
  const open = $('todos').querySelector('details')?.open;
  $('todos').replaceChildren(...[h('ul', {}, todo.map(i => row(mk(i)))), !todo.length && h('p', { class: 'note' }, 'Les idées notées ici restent sous la main. ' + (api.phone ? 'Touchez-en une pour lui donner une date.' : "Glissez-en une dans l'agenda pour la planifier.")),
    late.length && h('div', { class: 'late' }, h('h3', {}, `En retard (${late.length})`), h('ul', {}, late.map(row))),
    done.length && h('details', { open: !!open }, h('summary', {}, plural(done.length, 'terminée')), h('ul', {}, done.map(i => row(mk(i)))))].filter(Boolean));
}
const OS = api.linux ? "l'ordinateur" : 'Windows';
// Android : une mise à jour attend un appui, ou TimeNote n'a pas encore le droit de s'installer tout seul
function renderMaj() {
  const n = $('notice'), m = api.maj.etat(), prete = m.prete && !m.seule && S.ui.majTard !== m.prete, accord = m.auto && m.accord && !m.prete && !S.data.settings.askedAutostart;
  n.hidden = !prete && !accord; if (n.hidden) return;
  const oui = (t, fn) => h('button', { type: 'button', class: 'btn primary', onclick: fn }, t), non = (t, fn) => h('button', { type: 'button', class: 'btn', onclick: fn }, t);
  if (prete) n.replaceChildren(h('p', {}, h('b', {}, `TimeNote ${m.prete} est prêt. `), 'Vos rendez-vous sont gardés. ' + (m.permis ? "TimeNote se ferme pendant l'installation : rouvrez-le ensuite." : "Android vous demandera d'abord d'autoriser TimeNote.")),
    non('Plus tard', () => { S.ui.majTard = m.prete; S.render(); }), oui('Installer', () => api.maj.installer()));
  else n.replaceChildren(h('p', {}, h('b', {}, 'Recevoir les nouveautés sans rien faire ? '), "Autorisez TimeNote à installer ses propres mises à jour. Vos rendez-vous restent sur ce téléphone."),
    non('Non merci', () => setSetting({ askedAutostart: true })), oui('Autoriser', () => { setSetting({ askedAutostart: true }); api.maj.installer(); }));
}
function renderNotice() {
  if (api.maj) return renderMaj();
  if (api.phone) { // page web ouverte dans Safari : elle ne s'installe pas toute seule
    const n = $('notice'); n.hidden = !api.install || S.ui.noInstall;
    if (!n.hidden) n.replaceChildren(h('p', {}, h('b', {}, 'Installez TimeNote avant de vous en servir. '), "Touchez le bouton Partager de Safari, puis « Sur l'écran d'accueil ». Ouvrez-le ensuite depuis son icône : ce que vous notez ici n'y serait pas."),
      h('button', { type: 'button', class: 'btn', onclick() { S.ui.noInstall = true; S.render(); } }, 'Juste essayer'));
    return;
  }
  const n = $('notice'); n.hidden = S.data.settings.askedAutostart || !S.canAutostart;
  if (!n.hidden) n.replaceChildren(h('p', {}, h('b', {}, "Recevoir les rappels même sans ouvrir l'agenda ? "), "Il peut démarrer avec " + OS + ", discrètement" + (api.linux ? '.' : ", à côté de l'horloge.")),
    h('button', { type: 'button', class: 'btn', onclick: () => setSetting({ askedAutostart: true }) }, 'Non merci'), h('button', { type: 'button', class: 'btn primary', async onclick() { const ok = await api.autostart(true); setSetting({ askedAutostart: true }); toast(ok ? `C'est fait : l'agenda démarrera avec ${OS}.` : (api.linux ? 'Le système' : 'Windows') + " a refusé. Vous pouvez réessayer dans les réglages."); } }, 'Oui, démarrer avec ' + OS));
}

/* ---------- Navigation ---------- */
const clearSearch = () => { S.ui.query = ''; $('search').value = ''; };
const closeSide = () => document.body.classList.remove('sideopen');
function move(n) {
  const v = S.ui.view; clearSearch(); miniMonth = null;
  S.ui.cursor = v === 'month' ? addMonths(startOfMonth(S.ui.cursor), n) : S.ui.cursor + n * (v === 'day' ? 1 : v === 'week' ? weekDays().length : 7) * DAY; S.render();
}
function setView(v) { clearSearch(); S.ui.view = v; miniMonth = null; if (v === 'list') { S.ui.listDays = 60; if (S.ui.cursor < startOfDay(nowMs())) S.ui.cursor = startOfDay(nowMs()); } S.data = { ...S.data, settings: { ...S.data.settings, view: v } }; save(); S.render(); }
const toToday = () => { clearSearch(); miniMonth = null; S.ui.cursor = startOfDay(nowMs()); S.render(); };
$('prev').onclick = () => move(-1); $('next').onclick = () => move(1); $('today').onclick = toToday;
$('views').onclick = e => e.target.dataset.v && setView(e.target.dataset.v);
$('toggle').onclick = () => narrow.matches ? document.body.classList.toggle('sideopen') : setSetting({ side: !S.data.settings.side });
$('shade').onclick = closeSide;
$('search').oninput = () => { S.ui.query = $('search').value.trim(); S.render(); };
$('noteform').onsubmit = e => { e.preventDefault(); const t = $('note').value.trim(); if (!t) return; $('note').value = ''; addItem({ ...blank(null, null, true, 'task'), title: t }, 'Noté'); $('note').focus(); };

/* ---------- Ajout rapide ---------- */
const EXAMPLES = ['Déjeuner avec Paul demain 12h30 @ Chez Marcel', 'Yoga tous les lundis et jeudis à 18h30', 'Vacances du 3 au 10 août', 'tâche payer le loyer le 5'];
const q = $('q'), box = $('hintbox');
const read = () => { const it = parse(q.value, { now: nowMs(), calendars: S.data.calendars, reminder: S.data.settings.reminder, duration: S.data.settings.duration }); return ensureReminder({ ...it, cal: it.cal || blank(null).cal, exdates: [], doneDates: [], done: false }); };
function whenText(i) {
  if (!i.start) return 'sans date, dans la liste à faire';
  const [s, e] = span(i), t = nowMs(), near = fmtDay(s, { today: t }), full = fmtDay(s), day = near === full || near.includes(full) ? near : `${near}, ${full}`;
  if (i.allDay) return e - s > DAY ? `du ${fmtDay(s)} au ${fmtDay(e - DAY)} (${fmtDuration((e - s) / MIN)})` : day + ', toute la journée';
  return `${day}, ${fmtTime(s)} à ${fmtTime(e)}${startOfDay(e) > startOfDay(s) && e > startOfDay(e) ? ' (' + (e - s < DAY ? 'le lendemain' : fmtDay(e)) + ')' : ''}`;
}
function hintbox() {
  const v = q.value.trim(); box.hidden = document.activeElement !== q; if (box.hidden) return;
  if (!v) return box.replaceChildren(h('p', { class: 'note' }, 'Écrivez comme vous parlez. Par exemple :'), ...EXAMPLES.map(x => h('button', { type: 'button', class: 'ex', onpointerdown: e => e.preventDefault(), onclick() { q.value = x; hintbox(); } }, x)));
  const i = read(), cal = S.data.calendars.find(c => c.id === i.cal), [s, e] = i.start ? span(i) : [0, 0];
  const clash = i.start && !i.allDay && i.type === 'event' ? expand(visible(), s, e).filter(o => o.item.type === 'event' && !o.item.allDay && o.start < e && o.end > s) : [];
  box.replaceChildren(h('div', { class: 'pv', style: { '--c': COLORS[cal.color] } }, h('i', { class: 'dot' }), h('div', {}, h('b', {}, i.title || 'Sans titre'), h('p', {}, cap(whenText(i))),
    h('p', { class: 'note' }, [i.type === 'task' ? 'Tâche' : 'Événement', cal.name, i.place, i.rrule && describeRule(i.rrule, s), i.reminders.length && 'rappel ' + i.reminders.map(r => describeReminder(r, i.allDay)).join(' et ')].filter(Boolean).join(', ')),
    clash.length > 0 && h('p', { class: 'warn' }, `En même temps que : ${clash.slice(0, 3).map(o => `${o.item.title} (${fmtTime(o.start)})`).join(', ')}`))),
    h('div', { class: 'foot' }, h('span', { class: 'note grow' }, api.phone ? '' : 'Entrée pour ajouter'), h('button', { type: 'button', class: 'btn', onpointerdown: x => x.preventDefault(), onclick: details }, 'Compléter'), h('button', { type: 'submit', class: 'btn primary', onpointerdown: x => x.preventDefault() }, 'Ajouter')));
}
function details() { const i = read(); q.value = ''; q.blur(); hintbox(); openEditor(null, i); }
q.oninput = q.onfocus = hintbox; q.onblur = () => setTimeout(hintbox);
q.onkeydown = e => { if (e.key === 'Escape') { q.value = ''; q.blur(); } if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); if (q.value.trim()) details(); } };
$('quick').onsubmit = e => {
  e.preventDefault(); if (!q.value.trim()) return;
  const i = read(); q.value = ''; q.blur(); clearSearch(); miniMonth = null;
  if (i.start) { const s = startOfDay(span(i)[0]); if (S.ui.view !== 'list' || s < S.ui.cursor) S.ui.cursor = s; else S.ui.listDays = Math.max(S.ui.listDays, (s - S.ui.cursor) / DAY + 7); }
  addItem(i, `« ${i.title || 'Sans titre'} » : ${whenText(i)}`);
};

/* ---------- Agendas ---------- */
function editCal(c) {
  const isNew = !c, d = { ...(c || { id: uid(), name: '', color: Object.keys(COLORS).find(k => !S.data.calendars.some(x => x.color === k)) || 'bleu', hidden: false, hours: false }) };
  return dialog('small', isNew ? 'Nouvel agenda' : 'Modifier l\'agenda', close => {
    const name = h('input', { type: 'text', value: d.name, maxLength: 60, 'aria-label': 'Nom', placeholder: 'Nom, par exemple Sport', autofocus: true });
    const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Couleur' }); const draw = () => { for (const b of sw.children) b.setAttribute('aria-checked', String(b.dataset.k === d.color)); };
    sw.append(...Object.entries(COLORS).map(([k, v]) => h('button', { type: 'button', role: 'radio', 'data-k': k, 'aria-label': k, title: cap(k), style: { '--c': v }, onclick() { d.color = k; draw(); } }))); draw();
    const count = h('input', { type: 'checkbox', checked: !!d.hours });
    const n = c ? S.data.items.filter(i => i.cal === c.id).length : 0;
    return h('form', { onsubmit(e) { e.preventDefault(); d.name = name.value.trim() || 'Agenda'; d.hours = count.checked; close(true); commit(isNew ? 'Agenda créé' : 'Agenda modifié', { calendars: isNew ? [...S.data.calendars, d] : S.data.calendars.map(x => x.id === d.id ? d : x) }); } },
      h('h2', {}, isNew ? 'Nouvel agenda' : 'Modifier l\'agenda'), name, sw, h('label', { class: 'tick count' }, count, 'Compter les heures de cet agenda'),
      h('div', { class: 'foot' }, c && S.data.calendars.length > 1 && h('button', { type: 'button', class: 'btn quiet danger-text', async onclick() { close(); if (!n || await confirmBox(`Supprimer « ${c.name} » ?`, `${plural(n, 'élément')} de cet agenda ${n > 1 ? 'seront supprimés' : 'sera supprimé'} avec lui.`, 'Supprimer', true)) commit(`Agenda « ${c.name} » supprimé`, { calendars: S.data.calendars.filter(x => x.id !== c.id), items: S.data.items.filter(i => i.cal !== c.id) }); } }, 'Supprimer'),
        h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn', onclick: () => close() }, 'Annuler'), h('button', { type: 'submit', class: 'btn primary' }, isNew ? 'Créer' : 'Enregistrer')));
  });
}
$('addcal').onclick = () => editCal();

/* ---------- Réglages ---------- */
async function importFile() {
  const f = await api.importFile(); if (!f) return;
  if (f.error) return toast(f.error);
  if (/BEGIN:VCALENDAR/i.test(f.text)) {
    const cal = { id: uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Import', color: Object.keys(COLORS).find(k => !S.data.calendars.some(x => x.color === k)) || 'gris', hidden: false };
    const r = fromIcs(f.text, cal.id), known = new Set(S.data.items.flatMap(i => [i.id, i.uid])), fresh = clean({ items: r.items.filter(i => !i.uid || !known.has(i.uid)), calendars: [cal] }).items, dup = r.items.length - fresh.length;
    if (!fresh.length) return toast(dup ? 'Tout est déjà dans votre agenda.' : 'Aucun événement trouvé dans ce fichier.');
    commit(`${plural(fresh.length, 'élément')} importé${fresh.length > 1 ? 's' : ''} dans « ${cal.name} »${dup ? `, ${dup} déjà présent${dup > 1 ? 's' : ''}` : ''}${r.simplified ? `, ${plural(r.simplified, 'répétition')} trop particulière${r.simplified > 1 ? 's' : ''} à vérifier` : ''}`, { calendars: [...S.data.calendars, cal], items: [...S.data.items, ...fresh] });
    return;
  }
  let raw; try { raw = JSON.parse(f.text); } catch { /* traité juste après */ }
  if (!raw || !Array.isArray(raw.items)) return toast("Ce fichier n'est ni un agenda .ics, ni une sauvegarde de TimeNote.");
  const d = clean(raw);
  if (await confirmBox('Remplacer par cette sauvegarde ?', `Elle contient ${plural(d.items.length, 'élément')}. L'agenda actuel en a ${S.data.items.length}. Vous pourrez annuler juste après.`, 'Remplacer')) commit('Sauvegarde restaurée', { items: d.items, calendars: d.calendars, templates: raw.templates ? d.templates : S.data.templates });
}
async function settings() {
  const auto = S.canAutostart && await api.autostart(), maj = api.maj?.etat();
  dialog('settings', 'Réglages', close => {
    const s = () => S.data.settings, sel = (k, opts) => { const e = h('select', { 'aria-label': k, onchange() { const v = JSON.parse(e.value); setSetting({ [k]: v }); } }, opts.map(([v, t]) => h('option', { value: JSON.stringify(v), selected: s()[k] === v }, t))); return e; };
    const tick = (label, on, fn) => { const i = h('input', { type: 'checkbox', checked: on, onchange: () => fn(i.checked) }); return h('label', { class: 'tick' }, i, label); }, line = (t, ...c) => h('div', { class: 'line' }, h('span', {}, t), h('div', {}, ...c));
    const rate = h('input', { type: 'number', min: 0, max: 9999, step: '0.01', class: 'rate', 'aria-label': 'Tarif horaire', placeholder: 'Aucun', value: s().rate || '', onchange() { const v = Math.round(parseFloat(rate.value) * 100) / 100; setSetting({ rate: v > 0 && v < 10000 ? v : 0 }); rate.value = s().rate || ''; } });
    const themes = h('div', { class: 'themes', role: 'radiogroup', 'aria-label': 'Thème' }), mark = () => {
      for (const b of [...themes.children, ...fonds.children]) b.setAttribute('aria-checked', String(b.dataset.k === s()[b.parentNode === themes ? 'theme' : 'fond']));
      for (const b of fonds.children) { const c = h('canvas', { width: 240, height: 104 }), k = b.dataset.k; b.firstChild.replaceWith(c); thumb(c, k === 'auto' ? THEMES[s().theme]?.[4] || 'none' : k).then(full => { b.classList.toggle('vide', !full); if (k === 'image') other.hidden = !full; }); }
    };
    // Arrière-plan : un décor, ou un fichier de l'appareil. Sans fichier gardé, « Mon image » ouvre le choix.
    const bad = h('p', { class: 'note', role: 'alert', hidden: true }), pick = async () => { bad.hidden = true; const why = await chooseFond(); if (why) { bad.textContent = why; bad.hidden = false; } mark(); };
    const other = h('button', { type: 'button', class: 'btn', hidden: true, onclick: pick }, "Changer d'image");
    const fonds = h('div', { class: 'fonds', role: 'radiogroup', 'aria-label': 'Arrière-plan' }, Object.entries(FONDS).map(([k, name]) => h('button', { type: 'button', role: 'radio', 'data-k': k, onclick() { if (k === 'image' && other.hidden) return pick(); bad.hidden = true; setSetting({ fond: k }); mark(); } }, h('canvas'), name)));
    themes.append(...[['auto', api.phone ? 'Comme le téléphone' : api.linux ? 'Comme le système' : 'Comme Windows', 'light', 'dark'], ...Object.entries(THEMES).map(([k, [name]]) => [k, name, k, k])].map(([k, name, a, b]) => h('button', { type: 'button', role: 'radio', 'data-k': k, onclick() { setSetting({ theme: k }); api.theme(k); mark(); } }, h('div', { class: 'demo' }, h('span', { 'data-theme': a }, h('i', {})), h('span', { 'data-theme': b }, h('i', {}))), name))); mark();
    const kb = (k, t) => h('li', {}, h('kbd', {}, k), t);
    return [h('div', { class: 'sh' }, h('h2', {}, 'Réglages'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Fermer', autofocus: true, onclick: () => close() }, icon('close'))), h('div', { class: 'ed-body' },
      h('h3', {}, 'Thème'), themes,
      h('h3', {}, 'Arrière-plan'), fonds, bad, h('div', { class: 'btns' }, other),
      line('Le fond se voit', sel('fondVu', [[1, 'Un peu'], [2, 'Normalement'], [3, 'Beaucoup']])), h('div', { class: 'ticks' }, tick('Animer le fond', s().fondAnime, v => setSetting({ fondAnime: v }))),
      h('p', { class: 'note' }, `Votre image peut être une photo, un GIF animé ou une vidéo sans le son. Elle reste sur ${api.phone ? 'ce téléphone' : 'cet ordinateur'}.`),
      h('h3', {}, 'Agenda'),
      line('Rappel par défaut', sel('reminder', [[null, 'Aucun'], [0, "À l'heure pile"], [5, '5 min avant'], [10, '10 min avant'], [15, '15 min avant'], [30, '30 min avant'], [60, '1 h avant'], [1440, '1 jour avant']])),
      line("Durée d'un événement", sel('duration', [[30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']])),
      line('Tarif horaire, pour estimer la paie', rate, ' € de l\'heure'),
      h('div', { class: 'ticks' }, tick('Son des rappels', s().sound, v => setSetting({ sound: v })), tick('Jours fériés', s().holidays, v => setSetting({ holidays: v })), tick("Tâches datées dans l'agenda", s().tasks, v => setSetting({ tasks: v })),
        S.canAutostart && tick('Démarrer avec ' + OS, auto, async v => { await api.autostart(v); setSetting({ askedAutostart: true }); })),
      api.blocked?.() && h('p', { class: 'note' }, 'Les notifications de TimeNote sont coupées sur ce téléphone : les rappels ne peuvent pas sonner.'), api.blocked?.() && h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', onclick() { close(); api.allow(); } }, 'Autoriser les rappels')),
      maj && [h('h3', {}, 'Mises à jour'), h('div', { class: 'ticks' }, tick('Mettre à jour TimeNote automatiquement', maj.auto, v => { api.maj.auto(v); renderNotice(); })), h('p', { class: 'note' }, `Vous avez la version ${maj.version}. Internet ne sert qu'à ces mises à jour : vos rendez-vous restent sur ce téléphone.`),
        h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', onclick() { close(); if (maj.prete) return api.maj.installer(); toast("Recherche d'une mise à jour…"); api.maj.chercher(); } }, maj.prete ? `Installer TimeNote ${maj.prete}` : 'Chercher maintenant'),
          maj.accord && !maj.prete && h('button', { type: 'button', class: 'btn', onclick() { close(); api.maj.installer(); } }, "Autoriser l'installation"))],
      h('h3', {}, 'Vos données'), h('p', { class: 'note' }, `Tout reste sur ${api.phone ? 'ce téléphone' : 'cet ordinateur'}. Une copie est gardée chaque jour, pendant 30 jours.${api.phone ? " Pour passer votre agenda d'un appareil à l'autre : « Créer une sauvegarde » sur le premier, « Importer un fichier » sur le second." : ''}`), api.phone && !api.android && h('p', { class: 'note' }, "Ici, les rappels s'affichent quand TimeNote est ouvert. Pour être prévenu à tout moment, exportez l'agenda et ouvrez-le avec Calendrier."),
      h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn', onclick() { close(); importFile(); } }, 'Importer un fichier'),
        h('button', { type: 'button', class: 'btn', async onclick() { const p = await api.exportFile('TimeNote.ics', toIcs(S.data.items, S.data.calendars)); if (p) { close(); toast('Agenda exporté'); } } }, 'Exporter pour Google, Outlook, iPhone'),
        h('button', { type: 'button', class: 'btn', async onclick() { const p = await api.exportFile(`Sauvegarde agenda ${toDay(nowMs())}.json`, JSON.stringify(S.data, null, 1)); if (p) { close(); toast('Sauvegarde créée'); } } }, 'Créer une sauvegarde'), !api.phone && h('button', { type: 'button', class: 'btn', onclick: () => api.openFolder() }, 'Ouvrir le dossier')),
      !api.phone && h('h3', {}, 'Raccourcis clavier'), !api.phone && h('ul', { class: 'keys' }, kb('N', 'ajouter'), kb('A', "aujourd'hui"), kb('J S M L', 'changer de vue'), kb('← →', 'avancer, reculer'), kb('/', 'rechercher'), kb('Ctrl Z', 'annuler'), kb('Échap', 'fermer')))];
  });
}
$('settings').onclick = settings;
$('news').onclick = openNews;
$('share').onclick = openShare;

/* ---------- Clavier, horloge, liens avec Windows ---------- */
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.matches?.('input, textarea, select');
  if (e.key === 'Escape') { if (stopStamp()) return; closeSide(); if (S.ui.query) { clearSearch(); S.render(); } if (typing) e.target.blur(); return; }
  if (e.ctrlKey && !e.altKey && !typing) { if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); } else if (e.key.toLowerCase() === 'f') { e.preventDefault(); $('search').focus(); } return; }
  if (typing || e.ctrlKey || e.altKey || e.metaKey) return;
  const act = { n: () => q.focus(), a: toToday, j: () => setView('day'), s: () => setView('week'), m: () => setView('month'), l: () => setView('list'), '/': () => $('search').focus(), arrowleft: () => move(-1), arrowright: () => move(1) }[e.key.toLowerCase()];
  if (act) { e.preventDefault(); act(); }
});
let lastDay = startOfDay(nowMs());
setInterval(() => { // la ligne « maintenant » avance, et minuit change de jour
  const d = startOfDay(nowMs()); if (d !== lastDay) { if (S.ui.cursor === lastDay) S.ui.cursor = d; lastDay = d; }
  if (!document.querySelector('dialog[open]') && !document.body.classList.contains('dragging') && !document.activeElement?.closest?.('#main, #side')) S.render();
}, 30000);
let rz, w0 = 0, h0 = 0;
new ResizeObserver(([e]) => { const { width: w, height: k } = e.contentRect; if (w === w0 && k === h0) return; w0 = w; h0 = k; clearTimeout(rz); rz = setTimeout(() => S.render(), 60); }).observe($('main'));
api.on('changed', d => { S.data = clean(d); S.undo = []; S.redo = []; S.render(); });
api.on('add', () => q.focus());
api.on('retour', renderNotice);
api.on('maj', e => { // Android : fin d'une recherche demandée, d'une installation, ou refus
  if (e.faite) toast(`TimeNote ${e.faite} est installé`, 'Nouveautés', openNews, 10000);
  else if (e.echec) toast(`TimeNote ${e.echec} n'a pas pu être installé.`);
  else if (e.recherche === 'prete') toast(`TimeNote ${api.maj.etat().prete} est prêt`, 'Installer', () => api.maj.installer(), 0);
  else toast(e.recherche === 'rien' ? 'TimeNote est à jour' : "Recherche impossible. Vérifiez la connexion à Internet.");
});
api.on('remind', list => { const [o] = list; toast('Rappel : ' + list.slice(0, 3).map(x => x.item.title + (x.item.allDay ? '' : ', ' + fmtTime(x.start))).join(' ; ') + (list.length > 3 ? '…' : ''), 'Voir', () => { goDay(o.start); if (!document.querySelector('dialog[open]')) openEditor(o); }, 0); });
// Touche retour du téléphone : ferme ce qui est ouvert, sinon répond non et l'application passe à l'arrière-plan.
window.retour = () => {
  const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return true; }
  if (stopStamp()) return true; if (document.body.classList.contains('sideopen')) { closeSide(); return true; }
  if (S.ui.query) { clearSearch(); S.render(); return true; } return false;
};
api.on('open', ({ id, key }) => { const i = S.data.items.find(x => x.id === id); if (!i) return; const o = i.start && occurrences(i, toMs(key), toMs(key) + DAY).find(x => x.key === key); if (o) { goDay(o.start); if (!document.querySelector('dialog[open]')) openEditor(o); } });
S.canAutostart = await api.canAutostart();
S.render(); await document.fonts.ready; api.ready();

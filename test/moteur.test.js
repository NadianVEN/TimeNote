import test from 'node:test';
import assert from 'node:assert/strict';
import { toMs, toDay, toStr, holiday, weekNumber, DAY, HOUR, MIN } from '../src/lib/dates.js';
import { occurrences, expand, editOccurrence, removeOccurrence, toggleDone, dueReminders, describeRule, setSpan } from '../src/lib/recur.js';
import { parse } from '../src/lib/parse.js';
import { toIcs, fromIcs } from '../src/lib/ics.js';
import { clean, DEFAULT, THEMES } from '../src/lib/model.js';
import { shiftSpan, worked, fmtHours } from '../src/lib/shifts.js';

const cals = DEFAULT().calendars;
const ev = o => ({ id: 'x', type: 'event', title: 'T', cal: 'perso', place: '', notes: '', allDay: false, start: '2026-01-05T09:00', end: '2026-01-05T10:00', reminders: [], rrule: null, exdates: [], doneDates: [], done: false, ...o });
const keys = (it, a, b) => occurrences(it, toMs(a), toMs(b)).map(o => o.key);

test('jours fériés et numéros de semaine', () => {
  assert.equal(holiday('2026-04-06'), 'Lundi de Pâques'); assert.equal(holiday('2027-05-06'), 'Ascension'); assert.equal(holiday('2026-12-25'), 'Noël');
  assert.equal(weekNumber(toMs('2026-12-28')), 53); assert.equal(weekNumber(toMs('2027-01-04')), 1); assert.equal(weekNumber(toMs('2026-01-01')), 1);
});
test('répétitions', () => {
  assert.deepEqual(keys(ev({ rrule: { freq: 'week', interval: 2, days: [0, 2] } }), '2026-01-01', '2026-02-01'), ['2026-01-05', '2026-01-07', '2026-01-19', '2026-01-21']);
  assert.deepEqual(keys(ev({ start: '2026-01-31', end: '2026-01-31', allDay: true, rrule: { freq: 'month', interval: 1 } }), '2026-01-01', '2026-05-01'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(keys(ev({ start: '2024-02-29', end: '2024-02-29', allDay: true, rrule: { freq: 'year', interval: 1 } }), '2027-01-01', '2029-01-01'), ['2027-02-28', '2028-02-29']);
  assert.deepEqual(keys(ev({ start: '2026-01-30T09:00', end: '2026-01-30T10:00', rrule: { freq: 'month', interval: 1, mode: 'pos' } }), '2026-02-01', '2026-04-30'), ['2026-02-27', '2026-03-27', '2026-04-24']);
  assert.deepEqual(keys(ev({ rrule: { freq: 'day', interval: 3, until: '2026-01-12' }, exdates: ['2026-01-08'] }), '2026-01-01', '2026-02-01'), ['2026-01-05', '2026-01-11']);
  assert.equal(keys(ev({ rrule: { freq: 'day', interval: 1 } }), '2036-06-10', '2036-06-17').length, 7);
});
test('garde de nuit : une seule entrée, visible les deux jours', () => {
  const n = ev({ start: '2026-01-05T19:00', end: '2026-01-06T07:00' });
  assert.equal(keys(n, '2026-01-05', '2026-01-07').length, 1); assert.equal(keys(n, '2026-01-06', '2026-01-07').length, 1); assert.equal(keys(n, '2026-01-07', '2026-01-08').length, 0);
});
test('modifier une seule occurrence, la suite ou toute la série', () => {
  const s = ev({ rrule: { freq: 'week', interval: 1, days: [0] } }), occ = occurrences(s, toMs('2026-01-19'), toMs('2026-01-20'))[0];
  const moved = setSpan(s, occ.start + DAY + HOUR, occ.end + DAY + HOUR, false), show = l => expand(l, toMs('2026-01-01'), toMs('2026-02-03')).map(o => new Date(o.start).toISOString().slice(5, 13));
  assert.deepEqual(show(editOccurrence([s], occ, moved, 'one')), ['01-05T09', '01-12T09', '01-20T10', '01-26T09', '02-02T09']);
  assert.deepEqual(show(editOccurrence([s], occ, moved, 'next')), ['01-05T09', '01-12T09', '01-20T10', '01-27T10']);
  assert.deepEqual(show(editOccurrence([s], occ, moved, 'all')), ['01-06T10', '01-13T10', '01-20T10', '01-27T10']);
  assert.deepEqual(show(removeOccurrence([s], occ, 'one')), ['01-05T09', '01-12T09', '01-26T09', '02-02T09']);
  assert.deepEqual(show(removeOccurrence([s], occ, 'next')), ['01-05T09', '01-12T09']);
  assert.equal(removeOccurrence([s], occ, 'all').length, 0);
});
test('cocher une tâche répétée ne coche que ce jour', () => {
  const t = ev({ type: 'task', rrule: { freq: 'day', interval: 1 } }), o = occurrences(t, toMs('2026-01-06'), toMs('2026-01-07'))[0];
  assert.deepEqual(expand(toggleDone([t], o), toMs('2026-01-05'), toMs('2026-01-08')).map(x => x.done), [false, true, false]);
});
test('rappels : chacun une seule fois, y compris des jours avant', () => {
  const e = ev({ reminders: [0, 2880] }), due = (a, b) => dueReminders([e], toMs(a), toMs(b)).length;
  assert.equal(due('2026-01-03T08:59', '2026-01-03T09:00'), 1); assert.equal(due('2026-01-03T09:00', '2026-01-03T09:01'), 0); assert.equal(due('2026-01-05T08:59', '2026-01-05T09:00'), 1);
  assert.equal(dueReminders([ev({ allDay: true, start: '2026-01-05', end: '2026-01-05', reminders: [1440] })], toMs('2026-01-04T08:59'), toMs('2026-01-04T09:00')).length, 1);
});

const NOW = toMs('2026-12-25T10:20'); // vendredi
const P = s => parse(s, { now: NOW, calendars: cals });
test('une date écrite après l\'heure n\'est pas prise pour des minutes', () => {
  const at = (l, start, end) => { for (const s of l) { const d = P('Dentiste ' + s); assert.deepEqual([d.title, d.start, d.end], ['Dentiste', '2026-12-29T' + start, '2026-12-29T' + end], s); } };
  at(['15h 29/12', '15h 29/12/2026', '15h 29 décembre', '15 h 29 déc.', '15h pendant 1h 29/12', '15h 1h 29/12', '29/12 15h'], '15:00', '16:00');
  at(['14h à 15h 29/12/2026', '14h-15h 29/12', '14h à 15h 29 décembre', 'de 14h à 15h 29/12'], '14:00', '15:00');
  at(['29/12 15h30', '29/12 15h 30', '15h30 29/12', '15 h 30 29/12'], '15:30', '16:30');
});
const C = (s, exp) => test('phrase : ' + s, () => { const r = P(s); for (const [k, v] of Object.entries(exp)) assert.deepEqual(r[k], v, `${k} → ${JSON.stringify(r)}`); });
C('Dentiste mardi 15h rappel 30 min', { title: 'Dentiste', start: '2026-12-29T15:00', end: '2026-12-29T16:00', reminders: [30] });
C('Dentiste mardi 14h30 pendant 45 min #santé rappel 1h avant', { title: 'Dentiste', start: '2026-12-29T14:30', end: '2026-12-29T15:15', cal: 'sante', reminders: [60] });
C('déjeuner avec Paul demain de 12h à 13h30 @ Chez Marcel', { title: 'Déjeuner avec Paul', start: '2026-12-26T12:00', end: '2026-12-26T13:30', place: 'Chez Marcel' });
C('Yoga tous les lundis et jeudis à 18h30', { title: 'Yoga', start: '2026-12-28T18:30', rrule: { freq: 'week', interval: 1, days: [0, 3] } });
C('Vacances du 3 au 10 août', { title: 'Vacances', start: '2027-08-03', end: '2027-08-10', allDay: true });
C('Vacances du 28 décembre au 3 janvier', { title: 'Vacances', start: '2026-12-28', end: '2027-01-03', allDay: true });
C('Anniversaire de Léa le 12 mars', { title: 'Anniversaire de Léa', start: '2027-03-12', allDay: true, rrule: { freq: 'year', interval: 1 } });
C('garde 19h-7h demain', { title: 'Garde', start: '2026-12-26T19:00', end: '2026-12-27T07:00' });
C('acheter du pain', { type: 'task', title: 'Acheter du pain', start: null });
C('tâche payer le loyer le 5 janvier', { type: 'task', title: 'Payer le loyer', start: '2027-01-05', allDay: true });
C('réunion après-demain matin', { title: 'Réunion', start: '2026-12-27T09:00' });
C('Appeler maman ce soir', { title: 'Appeler maman', start: '2026-12-25T20:00' });
C('sortir le gâteau dans 20 minutes', { title: 'Sortir le gâteau', start: '2026-12-25T10:40' });
C('Cinéma samedi soir', { title: 'Cinéma', start: '2026-12-26T20:00' });
C('RDV médecin le 14/02 à 9h15', { title: 'RDV médecin', start: '2027-02-14T09:15' });
C('Réunion équipe lundi prochain 10h', { title: 'Réunion équipe', start: '2026-12-28T10:00' });
C('Foot tous les mercredis 14h jusqu\'au 30 juin', { title: 'Foot', start: '2026-12-30T14:00', rrule: { freq: 'week', interval: 1, days: [2], until: '2027-06-30' } });
C('poubelles un mardi sur deux', { title: 'Poubelles', start: '2026-12-29', rrule: { freq: 'week', interval: 2, days: [1] } });
C('Acheter 3 baguettes', { type: 'task', title: 'Acheter 3 baguettes' });
C('Concert vendredi 15 janvier 20h', { title: 'Concert', start: '2027-01-15T20:00' });
C('Sport 7h', { title: 'Sport', start: '2026-12-26T07:00' });
C('Week-end à Rome', { title: 'À Rome', start: '2026-12-26', end: '2026-12-27' });
C('café à 8h du soir', { title: 'Café', start: '2026-12-25T20:00' });
C('Formation de 9h à 17h du lundi au vendredi', { title: 'Formation', start: '2026-12-28T09:00', end: '2026-12-28T17:00' });
C('Fête de Noël à midi', { title: 'Fête de Noël', start: '2026-12-25T12:00' });

test('export puis import : rien ne se perd', () => {
  const src = [ev({ id: 'a', title: 'Réunion ; budget, équipe\\1', notes: 'ligne 1\nligne 2 ' + 'é'.repeat(100), place: 'Salle 3', reminders: [10, 60], rrule: { freq: 'week', interval: 2, days: [0, 3], until: '2026-06-30' }, exdates: ['2026-01-19'] }),
    ev({ id: 'b', allDay: true, start: '2026-02-01', end: '2026-02-05', reminders: [0, 1440] }), ev({ id: 'c', type: 'task', done: true }),
    ev({ id: 'd', type: 'task', start: null, end: null, allDay: true }), ev({ id: 'e', allDay: true, start: '2026-01-31', end: '2026-01-31', rrule: { freq: 'month', interval: 1 } })];
  const text = toIcs(src, cals); assert.ok(text.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  const back = fromIcs(text, 'perso').items;
  for (const [i, s] of src.entries()) for (const k of ['type', 'title', 'notes', 'place', 'start', 'end', 'allDay', 'exdates', 'done']) assert.deepEqual(back[i][k], s[k], s.id + k);
  assert.deepEqual(back[0].rrule, src[0].rrule); assert.deepEqual(back[0].reminders, [10, 60]); assert.deepEqual(back[1].reminders, [0, 1440]); assert.equal(back[4].rrule.dom, 31);
});
test('import Google : fuseau, exception déplacée, nombre de fois', () => {
  const r = fromIcs(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:1', 'DTSTART;TZID=Europe/Paris:20260325T090000', 'DTEND;TZID=Europe/Paris:20260325T100000', 'RRULE:FREQ=WEEKLY;COUNT=3', 'SUMMARY:Cours', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:1', 'RECURRENCE-ID;TZID=Europe/Paris:20260401T090000', 'DTSTART;TZID=Europe/Paris:20260402T110000', 'DTEND;TZID=Europe/Paris:20260402T120000', 'SUMMARY:Cours déplacé', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:2', 'DTSTART:20260701T100000Z', 'DTEND:20260701T110000Z', 'SUMMARY:Appel', 'END:VEVENT', 'END:VCALENDAR'].join('\n'), 'perso');
  assert.deepEqual(expand(r.items, toMs('2026-03-01'), toMs('2026-05-01')).map(o => o.item.title + new Date(o.start).toISOString().slice(5, 16)), ['Cours03-25T09:00', 'Cours déplacé04-02T11:00', 'Cours04-08T09:00']);
  const a = r.items.find(i => i.title === 'Appel'), l = new Date('2026-07-01T10:00Z'); assert.equal(+a.start.slice(11, 13), l.getHours());
});
test('fichier abîmé : on garde ce qui est lisible', () => {
  assert.equal(clean(null).items.length, 0);
  const c = clean({ items: [{ title: 'ok', start: '2026-01-01', allDay: true }, { start: 'zzz' }, 4, { title: 'fin avant début', start: '2026-01-02T10:00', end: '2026-01-02T09:00', rrule: { freq: 'week', days: [9, 1] } }], calendars: 'x' });
  assert.equal(c.items.length, 2); assert.equal(c.items[1].end, '2026-01-02T10:00'); assert.deepEqual(c.items[1].rrule.days, [1]);
});
test('texte des répétitions', () => assert.equal(describeRule({ freq: 'week', interval: 2, days: [0, 3] }, 0), 'tous les lundis et jeudis, une semaine sur 2'));

test("rappel à l'heure (pile)", () => {
  for (const f of ["Gâteau 15h rappel à l'heure", "Gâteau 15h rappel à l'heure pile"]) { const d = parse(f, { now: Date.UTC(2026, 11, 1, 8), calendars: DEFAULT().calendars, reminder: 10, duration: 60 }); assert.equal(d.title, 'Gâteau'); assert.deepEqual(d.reminders, [0]); }
});

test('créneaux : fin le lendemain, données abîmées écartées', () => {
  const day = toMs('2026-12-28');
  assert.deepEqual(shiftSpan({ from: '09:00', to: '14:00' }, day).map(toStr), ['2026-12-28T09:00', '2026-12-28T14:00']);
  assert.deepEqual(shiftSpan({ from: '22:00', to: '06:00' }, day).map(toStr), ['2026-12-28T22:00', '2026-12-29T06:00']);
  const d = clean({ templates: [{ id: 'a', title: 'Boulot', from: '09:00', to: '14:00', cal: 'disparu' }, { id: 'a', from: '09:00', to: '10:00' }, { id: 'b', from: '25:00', to: '10:00' }, { id: 'c', from: '10:00', to: '10:00' }, null] });
  assert.equal(d.templates.length, 1); assert.equal(d.templates[0].cal, d.calendars[0].id); assert.deepEqual(clean({ items: [] }).templates, []);
});
test('heures : agendas comptés, chevauchement, nuit coupée, répétition', () => {
  const cals = clean({ calendars: [{ id: 'travail', name: 'T' }, { id: 'perso', name: 'P' }] }).calendars, a = toMs('2026-12-28'), b = toMs('2027-01-04');
  assert.deepEqual(cals.map(c => c.hours), [true, false]);
  const ev = (start, end, x = {}) => ({ id: start + end, type: 'event', title: 'x', start, end, allDay: false, cal: 'travail', rrule: null, exdates: [], doneDates: [], ...x });
  const items = [ev('2026-12-28T09:00', '2026-12-28T14:00'), ev('2026-12-28T10:00', '2026-12-28T11:00'), ev('2026-12-28T13:00', '2026-12-28T14:30'), ev('2026-12-29T09:00', '2026-12-29T18:00', { cal: 'perso' }), ev('2027-01-03T22:00', '2027-01-04T06:00'), ev('2026-12-30', '2026-12-30', { allDay: true }), ev('2026-12-22T09:00', '2026-12-22T10:00', { rrule: { freq: 'week', interval: 1, days: [1] } })];
  assert.equal(worked(items, cals, a, b), 330 + 120 + 60);
  assert.equal(fmtHours(1440), '24 h'); assert.equal(fmtHours(330), '5 h 30'); assert.equal(fmtHours(0), '0 h');
});
test('thèmes : anciens et nouveaux gardés, valeur inconnue remplacée', () => {
  const keep = theme => clean({ ...DEFAULT(), settings: { theme } }).settings.theme;
  for (const k of ['auto', ...Object.keys(THEMES)]) assert.equal(keep(k), k);
  for (const k of ['toString', 'bleu', null, 3]) assert.equal(keep(k), 'auto');
  const fond = s => { const { fond, fondVu, fondAnime } = clean({ ...DEFAULT(), settings: s }).settings; return [fond, fondVu, fondAnime]; };
  assert.deepEqual(fond({}), ['auto', 2, true]); assert.deepEqual(fond({ fond: 'image', fondVu: 3, fondAnime: false }), ['image', 3, false]);
  for (const x of ['toString', '../a', null, 7]) assert.deepEqual(fond({ fond: x, fondVu: 9, fondAnime: 'x' }).slice(0, 2), ['auto', 2]);
});

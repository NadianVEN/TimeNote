import test from 'node:test'; import assert from 'node:assert/strict'; import zlib from 'node:zlib';
import { byDay, decodeWeek, encodeWeek, weekText, weekTitle } from '../src/lib/partage.js';
import { DAY, HOUR, toMs } from '../src/lib/dates.js';
const from = toMs('2026-12-21'), ev = (d, a, b, title, x = {}) => ({ title, place: '', start: from + d * DAY + a * HOUR, end: from + d * DAY + b * HOUR, allDay: false, color: '#2f5bd8', ...x });
const pack = v => zlib.deflateRawSync(JSON.stringify(v)).toString('base64url');

test('titre de semaine', () => {
  assert.equal(weekTitle(from), 'Semaine du 21 au 27 décembre 2026'); assert.equal(weekTitle(toMs('2026-12-28')), 'Semaine du 28 décembre 2026 au 3 janvier 2027'); assert.equal(weekTitle(toMs('2027-02-01')), 'Semaine du 1er au 7 février 2027');
});
test('le lien rend exactement la semaine', async () => {
  const w = { from, rows: [ev(0, 9, 14, 'Boulot', { place: 'Librairie' }), ev(4, 0, 24, 'Noël 🎄 "é" <b>', { allDay: true, color: '#1a7f53' }), ev(-1, 22, 30, 'Nuit')] };
  const code = await encodeWeek(w); assert.match(code, /^[\w-]+$/); assert.deepEqual(await decodeWeek(code), w);
  assert.deepEqual(await decodeWeek(await encodeWeek({ from, rows: [] })), { from, rows: [] });
});
test('une semaine chargée tient dans un lien raisonnable', async () => {
  const rows = Array.from({ length: 35 }, (_, i) => ev(i % 7, 8 + i % 5, 9 + i % 5, 'Rendez-vous numéro ' + i, { place: 'Salle ' + i })); assert.ok((await encodeWeek({ from, rows })).length < 1500);
});
test('liens abîmés ou piégés', async () => {
  const good = await encodeWeek({ from, rows: [ev(0, 9, 10, 'x')] });
  for (const c of ['', 'abc', good.slice(0, -6), '<script>', 'A'.repeat(70000), pack({}), pack(null), pack([2, '2026-12-21', [], []]), pack([1, '2026-02-31', [], []]), pack([1, '2026-12-21', [], 'x']), pack([1, '2026-12-21', [], ['a'.repeat(5e6)]])]) assert.equal(await decodeWeek(c), null, c.slice(0, 30));
  const w = await decodeWeek(pack([1, '2026-12-21', ['red;background:url(//x)'], [['a', 0, 60, 0, 0], ['b', 60, 0, 0, 0], ['c', 1e99, 1e99, 0, 0], 7, [{}, 0, 60, 0, '__proto__', ['p']]]]));
  assert.equal(w.rows.length, 2); assert.ok(w.rows.every(r => r.color === '#5f6b80' && typeof r.title === 'string' && typeof r.place === 'string'));
});
test('texte du mail et jours', () => {
  const w = { from, rows: [ev(-1, 22, 30, 'Nuit'), ev(0, 9, 14, 'Boulot', { place: 'Librairie' }), ev(4, 0, 48, 'Congés', { allDay: true }), ev(6, 22, 30, 'Garde')] };
  assert.equal(weekText(w), "Semaine du 21 au 27 décembre 2026\n\nLundi 21 décembre\n- Jusqu'à 06:00 : Nuit\n- 09:00 à 14:00 : Boulot (Librairie)\n\nVendredi 25 décembre\n- Toute la journée : Congés\n\nSamedi 26 décembre\n- Toute la journée : Congés\n\nDimanche 27 décembre\n- 22:00 à 06:00 : Garde");
  assert.deepEqual(byDay(w).map(d => d.rows.length), [2, 0, 0, 0, 1, 1, 1]); assert.equal(weekText({ from, rows: [] }), 'Semaine du 21 au 27 décembre 2026\n\nRien de prévu.');
});

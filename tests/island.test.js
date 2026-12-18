import test from 'node:test';
import assert from 'node:assert/strict';
import { hills, islandField, islandSummary } from '../src/logic/islandField.js';
import { renderIsland, renderMap } from '../src/logic/islandRender.js';
import { islandRows, rowsKey } from '../src/logic/islandLog.js';
import { toggleCheck } from '../src/logic/habits.js';

const HABITS = [{ id: 'coding', name: 'Coding' }, { id: 'guitar', name: 'Guitar' }];
const check = (habit, date) => toggleCheck([], habit, date, Date.parse(`${date}T12:00:00Z`));
const row = (date, ...done) => ({ date, done });
const maxIn = (f, day) => { // highest point near one day
  const j = Math.round(((day + 1.1) / f.depth) * (f.d - 1)); let m = -9;
  for (let i = 0; i < f.w; i += 1) m = Math.max(m, f.data[j * f.w + i]);
  return m;
};

test('a run of days builds a higher hill, capped after four days', () => {
  const h = hills(Array.from({ length: 6 }, (_, i) => row(`2026-12-0${i + 1}`, true))).map((r) => r[0]);
  assert.ok(h[0] < h[1] && h[1] < h[2] && h[2] < h[3]);
  assert.equal(h[3], h[5]);
});

test('logged days are land and quiet days are water', () => {
  const rows = [row('2026-12-01', true, false), row('2026-12-02', false, false), row('2026-12-03', false, false), row('2026-12-04', false, false), row('2026-12-05', true, true)];
  const f = islandField(rows, { w: 80, perDay: 8 });
  assert.ok(maxIn(f, 0) > 0.2 && maxIn(f, 4) > 0.2);
  assert.ok(maxIn(f, 2) <= 0);
});

test('a day that was wiped is unknown, not water', () => {
  const entries = [check(HABITS[0], '2026-12-08'), check(HABITS[1], '2026-12-09')];
  const rows = islandRows(entries, HABITS, '2026-12-09', 4);
  assert.deepEqual(rows.map((r) => r.done), [null, null, [true, false], [false, true]]);
  assert.deepEqual(islandSummary(rows), { land: 2, water: 0, unknown: 2, islands: 1 });
});

test('no habits, no entries and one habit all draw without throwing', () => {
  for (const habits of [[], HABITS.slice(0, 1), HABITS]) {
    const f = islandField(islandRows([], habits, '2026-12-09', 5), { w: 40, perDay: 6 });
    assert.equal(renderIsland(f, 40, 30).length, 4800);
    assert.equal(renderMap(f, 40, 30).length, 4800);
  }
});

test('pixels are opaque and the same log draws the same picture', () => {
  const rows = islandRows([check(HABITS[0], '2026-12-09')], HABITS, '2026-12-09', 6);
  const a = renderIsland(islandField(rows, { w: 60, perDay: 8 }), 60, 40); const b = renderIsland(islandField(rows, { w: 60, perDay: 8 }), 60, 40);
  assert.deepEqual(a, b);
  for (let i = 3; i < a.length; i += 4) assert.equal(a[i], 255);
});

test('the cache key changes when a habit is ticked', () => {
  const a = rowsKey(islandRows([], HABITS, '2026-12-09', 3)); const b = rowsKey(islandRows([check(HABITS[0], '2026-12-09')], HABITS, '2026-12-09', 3));
  assert.notEqual(a, b);
});

import { islandWords } from '../src/logic/islandText.js';
test('islandWords says land, water and days not on this phone', () => {
  assert.equal(islandWords({ land: 9, water: 8, unknown: 14 }), '9 days on land, 8 days under water, 14 days not on this phone');
  assert.equal(islandWords({ land: 1, water: 0, unknown: 0 }), '1 day on land, 0 days under water');
  assert.equal(islandWords({ land: 0, water: 0, unknown: 0 }), 'No days to show yet');
});

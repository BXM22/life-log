import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWeeks, saveWeek, renameWeek, deleteWeek, weekToApply, weekSummary, MAX_WEEKS, MAX_WEEK_NAME,
} from '../src/logic/savedWeeks.js';

const days = { 1: [{ session: 'upper_a' }], 3: [{ session: 'lower', note: 'heavy' }] };
const areas = { Guitar: { 1: { minutes: 30 }, 2: {} }, Coding: { 3: { minutes: 45 } } };

test('saveWeek stores a named copy, newest first, with a clean snapshot', () => {
  const r = saveWeek([], '  Busy   week ', { days, areas }, 100);
  assert.equal(r.error, undefined);
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].name, 'Busy week');
  assert.equal(r.list[0].updatedAt, 100);
  assert.deepEqual(r.list[0].days, days);
  assert.deepEqual(r.list[0].areas, areas);
  const r2 = saveWeek(r.list, 'Light week', { days: null, areas: { Guitar: { 1: {} } } }, 200);
  assert.deepEqual(r2.list.map((w) => w.name), ['Light week', 'Busy week']);
});

test('saveWeek refuses empty, long, duplicate names, an empty week, and a full list', () => {
  assert.match(saveWeek([], '  ', { days, areas }, 1).error, /name/i);
  assert.match(saveWeek([], 'x'.repeat(MAX_WEEK_NAME + 1), { days, areas }, 1).error, /60/);
  const one = saveWeek([], 'A', { days, areas }, 1).list;
  assert.match(saveWeek(one, 'a', { days, areas }, 2).error, /already/i);
  assert.match(saveWeek([], 'Empty', { days: {}, areas: {} }, 1).error, /nothing/i);
  assert.match(saveWeek([], 'Empty', { days: null, areas: {} }, 1).error, /nothing/i);
  let full = [];
  for (let i = 0; i < MAX_WEEKS; i += 1) full = saveWeek(full, `W${i}`, { days, areas }, i).list;
  assert.match(saveWeek(full, 'One more', { days, areas }, 99).error, /30/);
});

test('a saved week is a copy: later changes to the source do not reach it', () => {
  const src = { 1: [{ session: 'upper_a' }] };
  const { list } = saveWeek([], 'A', { days: src, areas: {} }, 1);
  src[1].push({ session: 'lower' });
  assert.equal(list[0].days[1].length, 1);
});

test('renameWeek and deleteWeek', () => {
  const list = saveWeek(saveWeek([], 'A', { days, areas }, 1).list, 'B', { days, areas }, 2).list;
  const id = list.find((w) => w.name === 'A').id;
  assert.deepEqual(renameWeek(list, id, ' C ', 5).list.map((w) => w.name).sort(), ['B', 'C']);
  assert.match(renameWeek(list, id, 'b', 5).error, /already/i);
  assert.equal(renameWeek(list, id, 'a', 5).error, undefined); // same week, different case
  assert.deepEqual(deleteWeek(list, id).map((w) => w.name), ['B']);
  assert.equal(deleteWeek(list, 'nope').length, 2);
});

test('weekToApply keeps areas that exist and reports the ones that do not', () => {
  const w = saveWeek([], 'A', { days, areas }, 1).list[0];
  const r = weekToApply(w, ['guitar']);
  assert.deepEqual(Object.keys(r.areas), ['guitar']); // named as Learn names it now
  assert.deepEqual(r.skipped, ['Coding']);
  assert.deepEqual(r.days, days);
  assert.equal(weekToApply(saveWeek([], 'B', { days: null, areas }, 1).list[0], ['Coding']).days, undefined); // keeps today's Workout plan
});

test('weekSummary', () => {
  const w = saveWeek([], 'A', { days, areas }, 1).list[0];
  assert.equal(weekSummary(w), '2 sessions, 2 areas');
  assert.equal(weekSummary(saveWeek([], 'B', { days: null, areas: { Guitar: { 1: {} } } }, 1).list[0]), '1 area');
  assert.equal(weekSummary(saveWeek([], 'C', { days: { 1: [{ session: 'x' }] }, areas: {} }, 1).list[0]), '1 session');
});

test('normalizeWeeks drops junk and duplicates', () => {
  const good = saveWeek([], 'A', { days, areas }, 1).list[0];
  const out = normalizeWeeks([good, null, { id: 'x' }, { ...good, id: 'y', name: '' }, { ...good, id: 'z', name: 'a' }, 'junk']);
  assert.deepEqual(out.map((w) => w.name), ['A']);
  assert.deepEqual(normalizeWeeks('nope'), []);
});

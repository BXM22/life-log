import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorkDays, setWorkDay, workKey, plannedWorkFor, pruneWorkDays, WORK_DAYS_KEY } from '../src/logic/workDays.js';

const store = (init) => {
  const m = new Map(init ? [[WORK_DAYS_KEY, JSON.stringify(init)]] : []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), raw: () => JSON.parse(m.get(WORK_DAYS_KEY) ?? 'null') };
};
const full = {
  kumio: { nextUp: [{ task: 'Write the summary', short: 'Write summary' }, { task: 'Send invoice' }] },
  vrs: { nextUp: [{ task: 'Review demo script' }] },
};

test('workKey is the card and the lowercased, trimmed task text', () => {
  assert.equal(workKey('kumio', '  Write The  Summary '), 'kumio:write the summary');
});

test('load: garbage and bad weekdays give {}', () => {
  assert.deepEqual(loadWorkDays(store()), {});
  assert.deepEqual(loadWorkDays({ getItem: () => 'nope' }), {});
  assert.deepEqual(loadWorkDays(store({ 'kumio:a': 2, 'kumio:b': 9, 'kumio:c': 'x' })), { 'kumio:a': 2 });
});

test('setWorkDay sets, moves and clears (same day again clears)', () => {
  const s = store();
  assert.deepEqual(setWorkDay(s, 'kumio:a', 1), { 'kumio:a': 1 });
  assert.deepEqual(setWorkDay(s, 'kumio:a', 3), { 'kumio:a': 3 });
  assert.deepEqual(setWorkDay(s, 'kumio:a', 3), {});
  assert.deepEqual(s.raw(), {});
});

test('plannedWorkFor lists the tasks on that weekday with their tick index', () => {
  const map = { 'kumio:send invoice': 1, 'vrs:review demo script': 1, 'kumio:write the summary': 2 };
  assert.deepEqual(plannedWorkFor(full, map, 1).map((x) => [x.card, x.index, x.item.task]), [['kumio', 1, 'Send invoice'], ['vrs', 0, 'Review demo script']]);
  assert.deepEqual(plannedWorkFor(full, map, 4), []);
  assert.deepEqual(plannedWorkFor(null, map, 1), []);
});

test('pruneWorkDays drops tasks the brief no longer lists', () => {
  const map = { 'kumio:send invoice': 1, 'kumio:gone': 2 };
  assert.deepEqual(pruneWorkDays(map, full), { 'kumio:send invoice': 1 });
  assert.deepEqual(pruneWorkDays(map, null), map); // no brief yet: keep everything
});

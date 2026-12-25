import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSkips, saveSkips, addSkip, removeSkip, isSkipped, SKIPS_KEY } from '../src/logic/planSkips.js';

const TODAY = '2026-12-24';
const it = { date: '2026-12-22', kind: 'area', label: 'Guitar' };
const mem = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('add, read back and remove; names match in any case', () => {
  const s = mem();
  assert.equal(saveSkips(s, addSkip([], it, TODAY)), true);
  const list = loadSkips(s);
  assert.ok(isSkipped(list, { ...it, label: ' guitar ' }));
  assert.ok(!isSkipped(list, { ...it, kind: 'workout' }));
  assert.ok(!isSkipped(list, { ...it, date: '2026-12-21' }));
  assert.equal(addSkip(list, it, TODAY).length, 1);
  assert.deepEqual(removeSkip(list, it), []);
});

test('skips older than 60 days are dropped, day 60 stays', () => {
  const list = ['2026-10-24|area|x', '2026-10-25|area|x'];
  assert.deepEqual(addSkip(list, it, TODAY), ['2026-10-25|area|x', '2026-12-22|area|guitar']);
});

test('corrupt values, malformed items and blocked storage are safe', () => {
  const s = mem();
  for (const v of ['{bad', '{"a":1}', 'null', '7']) { s.m.set(SKIPS_KEY, v); assert.deepEqual(loadSkips(s), []); }
  s.m.set(SKIPS_KEY, '[1,null,"nope","2026-12-22|area|guitar"]');
  assert.equal(loadSkips(s).length, 1);
  assert.deepEqual(addSkip([], { date: 'x', kind: 'area', label: 'G' }, TODAY), []);
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.deepEqual(loadSkips(bad), []);
  assert.equal(saveSkips(bad, []), false);
});

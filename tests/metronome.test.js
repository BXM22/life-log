import test from 'node:test';
import assert from 'node:assert/strict';
import { clampBpm, isBpmLabel, beatsDue, loadBpm, saveBpm, BPM_KEY, DEFAULT_BPM } from '../src/logic/metronome.js';

test('clampBpm keeps whole numbers in 30 to 300 and falls back on nonsense', () => {
  assert.deepEqual([29, 30, 92.4, '120', 300, 999].map((v) => clampBpm(v)), [30, 30, 92, 120, 300, 300]);
  assert.deepEqual(['', null, 'abc', NaN].map((v) => clampBpm(v, 75)), [75, 75, 75, 75]);
});

test('isBpmLabel', () => {
  assert.ok(isBpmLabel('Best BPM') && isBpmLabel('bpm'));
  assert.ok(!isBpmLabel('Pages') && !isBpmLabel('') && !isBpmLabel(null));
});

test('beatsDue walks the clock with even gaps and no repeats', () => {
  let next = 1;
  const all = [];
  for (let now = 1; now < 5; now += 0.025) {
    const r = beatsDue({ next, bpm: 120, now, ahead: 0.12 });
    all.push(...r.times);
    next = r.next;
  }
  assert.equal(all[0], 1);
  assert.ok(all.length >= 8);
  for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i] - all[i - 1] - 0.5) < 1e-9);
});

test('beatsDue after a long sleep drops the missed beats and stays in phase', () => {
  const r = beatsDue({ next: 10, bpm: 60, now: 600.3, ahead: 0.12 });
  assert.deepEqual(r, { times: [], next: 601 });
  assert.ok(beatsDue({ next: 10, bpm: 300, now: 600, ahead: 0.12 }).times.length <= 1);
});

test('the tempo is remembered; corrupt or blocked storage gives the default', () => {
  const m = new Map();
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(loadBpm(s), DEFAULT_BPM);
  assert.equal(saveBpm(s, 132), true);
  assert.equal(loadBpm(s), 132);
  m.set(BPM_KEY, 'junk');
  assert.equal(loadBpm(s), DEFAULT_BPM);
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadBpm(bad), DEFAULT_BPM);
  assert.equal(saveBpm(bad, 90), false);
});

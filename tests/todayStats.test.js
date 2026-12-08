import { test } from 'node:test';
import assert from 'node:assert/strict';
import { habitShare, habitDots, bodyStats, syncStats } from '../src/logic/todayStats.js';

let n = 0;
const e = (type, date, data, extra = {}) => ({
  id: `t${n += 1}`, type, date, data, updatedAt: 100, exportedAt: null, exportId: null, deletedAt: null, ...extra,
});
const check = (habit, date, extra = {}, data = {}) => e('habit_check', date, { habit, done: true, ...data }, extra);
const GUITAR = { id: 'guitar', name: 'Guitar' };
const CODING = { id: 'coding', name: 'Coding' };
const DAY = '2026-12-07';

test('habitShare counts checked habits for the day', () => {
  const entries = [check('Guitar', DAY), check('Coding', '2026-12-06'), check('Coding', DAY, { deletedAt: 5 })];
  assert.deepEqual(habitShare(entries, [GUITAR, CODING], DAY), { done: 1, total: 2, pct: 50 });
  assert.deepEqual(habitShare(entries, [GUITAR, CODING, { id: 'x', name: 'X' }], DAY), { done: 1, total: 3, pct: 33 });
  assert.deepEqual(habitShare([], [], DAY), { done: 0, total: 0, pct: 0 });
  assert.deepEqual(habitShare(null, null, DAY), { done: 0, total: 0, pct: 0 });
});

test('habitDots: done, missed, none, and today open', () => {
  const entries = [
    check('Guitar', '2026-12-01'),
    e('weigh_in', '2026-12-02', { weight_lb: 180 }), // logged, guitar not done -> missed
    check('Guitar', '2026-12-04', {}, { rest: true }), // rest day counts as done
    e('weigh_in', '2026-12-05', { weight_lb: 180 }, { deletedAt: 9 }), // deleted only -> none
    e('weigh_in', DAY, { weight_lb: 180 }), // today logged but guitar open -> none
  ];
  const dots = habitDots(entries, GUITAR, DAY);
  assert.equal(dots.length, 7);
  assert.equal(dots[6].date, DAY);
  assert.deepEqual(dots.map((d) => d.status), ['done', 'missed', 'none', 'done', 'none', 'none', 'none']);
  assert.deepEqual(dots.map((d) => d.date).slice(0, 2), ['2026-12-01', '2026-12-02']);
  assert.equal(habitDots([check('Guitar', DAY)], GUITAR, DAY, 3)[2].status, 'done');
  assert.equal(habitDots([], GUITAR, DAY, 3).length, 3);
});

test('bodyStats from entries and retained stats', () => {
  const entries = [
    e('weigh_in', '2026-12-01', { weight_lb: 183.3 }),
    e('weigh_in', '2026-12-06', { weight_lb: 181.25 }),
    e('weigh_in', '2026-12-05', { weight_lb: 150 }, { deletedAt: 3 }),
    e('guitar', DAY, { minutes: 20, focus: 'scales', best_bpm: 90 }),
    e('session', '2026-12-02', { area: 'Guitar', type: 'practice', minutes: 15, metric: 100, metricLabel: 'Best BPM', focus: '', notes: '' }),
    e('guitar', '2026-11-30', { minutes: 40, focus: 'x', best_bpm: 120 }), // 8 days back: not in week
    e('guitar', '2026-12-03', { minutes: 99, focus: 'x', best_bpm: 200 }, { deletedAt: 4 }),
  ];
  const stats = { weighIns: [{ date: '2026-11-20', weight_lb: 185 }], records: { bodyweight: [{ value: 179, date: '2026-10-01' }] }, lastSets: {} };
  const b = bodyStats(entries, DAY, stats);
  assert.deepEqual(b.latest, { lb: 181.25, date: '2026-12-06' });
  assert.equal(b.goal, 170);
  assert.equal(b.toGoal, 11.3);
  assert.deepEqual(b.lowest, { lb: 179, date: '2026-10-01' });
  assert.equal(b.guitarWeekMin, 35);
  assert.equal(b.bestBpm30, 120);
});

test('bodyStats with nothing logged', () => {
  assert.deepEqual(bodyStats([], DAY, null), { latest: null, goal: 170, toGoal: null, lowest: null, guitarWeekMin: 0, bestBpm30: null });
  const s = bodyStats([], DAY, { lastSets: { scales: { date: '2026-11-20', best_bpm: 95 }, old: { date: '2026-10-01', best_bpm: 150 } } });
  assert.equal(s.bestBpm30, 95);
});

test('syncStats wording and unexported days', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  const entries = [
    e('weigh_in', '2026-12-05', { weight_lb: 180 }), // never exported
    e('guitar', '2026-12-05', { minutes: 10 }),
    e('meal', '2026-12-06', { name: 'x' }, { exportedAt: 50, updatedAt: 120 }), // edited since export
    e('meal', '2026-12-04', { name: 'x' }, { exportedAt: 200, updatedAt: 100 }), // exported
    e('note', '2026-12-03', { title: 't' }), // notes do not count
    e('weigh_in', '2026-12-02', { weight_lb: 1 }, { deletedAt: 5 }), // deleted does not count
  ];
  assert.deepEqual(syncStats({ entries, lastExportAt: now - 12 * 60000, now }), { agoText: 'Last export 12 min ago', unexportedDays: 2 });
  assert.equal(syncStats({ entries: [], lastExportAt: now - 3 * 3600000, now }).agoText, 'Last export 3 h ago');
  assert.equal(syncStats({ entries: [], lastExportAt: now - 2 * 86400000 - 5, now }).agoText, 'Last export 2 d ago');
  assert.equal(syncStats({ entries: [], lastExportAt: now - 1000, now }).agoText, 'Last export just now');
  assert.deepEqual(syncStats({ entries: [], lastExportAt: null, now }), { agoText: 'Never exported', unexportedDays: 0 });
  assert.deepEqual(syncStats(), { agoText: 'Never exported', unexportedDays: 0 });
});

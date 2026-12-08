import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RUN_KEY, loadRun, saveRun, startRun, finishRun, reopenRun, runElapsed, clockText, durationText, quickSummary,
} from '../src/logic/quickRun.js';
import { workoutMarkdown, quickMinutes } from '../src/logic/workout.js';
import { createQuickWorkoutActions } from '../src/ui/quickWorkoutActions.js';

const day = '2026-12-07';
const T = Date.parse('2026-12-07T18:00:00-08:00');
const memory = (seed = {}) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const set = (exercise, weight, reps, at, kind = 'working', session = '__quick') => ({
  id: `${exercise}-${at}`, type: 'lift_set', date: day, updatedAt: at, deletedAt: null,
  data: { session, exercise, kind, weight, reps, seconds: null, side: null },
});

test('run storage: today only, garbage ignored, null clears', () => {
  const s = memory();
  assert.equal(loadRun(s, day), null);
  saveRun(s, startRun(day, T));
  assert.deepEqual(loadRun(s, day), { day, startAt: T, finishedAt: null, session: '__quick' });
  assert.equal(loadRun(s, '2026-12-08'), null); // yesterday's run is not today's
  s.setItem(RUN_KEY, '{nope');
  assert.equal(loadRun(s, day), null);
  saveRun(s, null);
  assert.equal(s.getItem(RUN_KEY), null);
});

test('a run saved today restores the quick workout pick when the app reopens', () => {
  const s = memory({ [RUN_KEY]: JSON.stringify(startRun(day, T, '__quick:upper')) });
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true });
  try {
    const state = { entries: [] };
    createQuickWorkoutActions({ state, today: () => day, saveFail: (e) => e.message, saveTemplate: async () => {} });
    assert.equal(state.wSession, '__quick:upper');
    assert.equal(state.wSessionDay, day);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
});

test('finish freezes the clock, reopen resumes from the start, finish twice keeps the first time', () => {
  const run = startRun(day, T);
  assert.equal(runElapsed(run, T + 90_000), 90_000);
  const done = finishRun(run, T + 42 * 60_000);
  assert.equal(runElapsed(done, T + 99 * 60_000), 42 * 60_000);
  assert.equal(finishRun(done, T + 50 * 60_000).finishedAt, T + 42 * 60_000);
  assert.equal(reopenRun(done).finishedAt, null);
});

test('clock and duration text', () => {
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(245_000), '4:05');
  assert.equal(clockText(3_729_000), '1:02:09');
  assert.equal(durationText(30_000), 'under 1 min');
  assert.equal(durationText(42 * 60_000), '42 min');
  assert.equal(durationText(65 * 60_000), '1 h 5 min');
  assert.equal(durationText(120 * 60_000), '2 h');
});

test('summary groups quick sets by exercise and sums working volume', () => {
  const entries = [
    set('Bench press', 45, 10, T + 1, 'warmup'),
    set('Bench press', 135, 8, T + 2),
    set('Bench press', 155, 6, T + 3),
    set('Pull-up', null, 10, T + 4),
    set('Squat', 225, 5, T + 5, 'working', 'lower'), // not a quick workout
    { ...set('Bench press', 200, 1, T + 6), deletedAt: T + 7 },
  ];
  const s = quickSummary(entries, day);
  assert.deepEqual(s.exercises.map((e) => e.name), ['Bench press', 'Pull-up']);
  assert.equal(s.setCount, 4);
  assert.equal(s.workingCount, 3);
  assert.equal(s.volume, 135 * 8 + 155 * 6);
});

test('export: a quick workout heading carries minutes from first to last set; templates are unchanged', () => {
  assert.equal(quickMinutes([set('A', 1, 1, T)]), 0);
  const lines = workoutMarkdown([
    set('Bench press', 135, 8, T),
    set('Bench press', 155, 6, T + 38 * 60_000 + 5_000),
    set('Squat', 225, 5, T, 'working', 'lower'),
  ]);
  assert.ok(lines.includes('### Quick workout (38 min)'));
  assert.ok(lines.includes('### Lower'));
});

test('Finish ticks the Workout habit only when a working set was logged; Keep logging unticks it', async () => {
  const calls = [];
  const state = { entries: [set('Bench press', 135, 8, Date.now())], tab: 'workout' };
  const a = createQuickWorkoutActions({
    state, today: () => day, saveFail: (e) => e.message, saveTemplate: async () => {},
    setWorkoutHabit: async (done) => { calls.push(done); return true; },
  });
  await a.qwFinish();
  assert.ok(state.qwRun.finishedAt);
  assert.deepEqual(calls, [true]);
  assert.equal(state.undo.action, 'qwReopen');
  await a.qwReopen();
  assert.equal(state.qwRun.finishedAt, null);
  assert.deepEqual(calls, [true, false]);

  const empty = { entries: [], tab: 'workout' };
  const calls2 = [];
  const b = createQuickWorkoutActions({ state: empty, today: () => day, saveFail: (e) => e.message, saveTemplate: async () => {}, setWorkoutHabit: async (d) => { calls2.push(d); return true; } });
  await b.qwFinish();
  assert.deepEqual(calls2, []); // nothing logged, nothing ticked
});

// ---- F77: Sync and Delete on the summary ----
import { quickSynced } from '../src/logic/quickRun.js';

test('quickSynced: every quick set exported and not edited since', () => {
  assert.equal(quickSynced([], day), false);
  const a = { ...set('Bench press', 135, 8, T), exportedAt: T + 10 };
  assert.equal(quickSynced([a], day), true);
  assert.equal(quickSynced([a, set('Bench press', 155, 6, T + 20)], day), false); // a new set is not in Dropbox yet
  assert.equal(quickSynced([{ ...a, updatedAt: T + 30 }], day), false); // edited after export
});

test('qwDelete tombstones every quick set, clears the run and pick, and unticks the habit', async () => {
  const saved = [];
  const calls = [];
  const other = set('Squat', 225, 5, T, 'working', 'lower');
  const state = { entries: [set('Bench press', 135, 8, T), set('Bench press', 155, 6, T + 1), other], tab: 'workout',
    wSession: '__quick', wSessionDay: day, activities: [] };
  const a = createQuickWorkoutActions({ state, today: () => day, saveFail: (e) => e.message, saveTemplate: async () => {},
    setWorkoutHabit: async (d) => { calls.push(d); return true; }, saveEntries: async (es) => { saved.push(...es); } });
  a.qwDeleteAsk();
  assert.equal(state.qwConfirmDelete, true);
  await a.qwDelete();
  assert.equal(saved.length, 2);
  assert.ok(saved.every((e) => e.deletedAt));
  assert.equal(state.entries.find((e) => e.id === other.id).deletedAt, null); // template sets untouched
  assert.equal(state.qwRun, null);
  assert.equal(state.wSession, null);
  assert.equal(state.tab, 'today');
  assert.deepEqual(calls, [false]);
  assert.match(state.msg, /2 sets removed/);
});

test('qwDelete keeps the Workout habit when BJJ still counts today', async () => {
  const calls = [];
  const bjj = { id: `bjj-${day}`, type: 'habit_check', date: day, deletedAt: null, updatedAt: T, data: { habit: 'BJJ', done: true } };
  const state = { entries: [set('Bench press', 135, 8, T), bjj], activities: [{ id: 'bjj', name: 'BJJ', days: [1], done: true, distance: false, sets: false, unit: 'mi' }] };
  const a = createQuickWorkoutActions({ state, today: () => day, saveFail: (e) => e.message, saveTemplate: async () => {},
    setWorkoutHabit: async (d) => { calls.push(d); return true; }, saveEntries: async () => {} });
  await a.qwDelete();
  assert.deepEqual(calls, []);
});

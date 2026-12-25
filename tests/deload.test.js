import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../src/logic/dates.js';
import { newEntry } from '../src/logic/entries.js';
import { weekDates } from '../src/logic/weekView.js';
import {
  DELOAD_KEY, deloadSuggestion, dismissDeload, emptyDeload, endDeload, isActive, isHidden, lighterWeight, loadDeload,
  normalizeDeload, prefillFor, saveDeload, startDeload,
} from '../src/logic/deload.js';
import { deloadCard, deloadNote } from '../src/ui/deloadCard.js';
import { createWorkoutExtrasActions } from '../src/ui/workoutExtrasActions.js';

const today = '2026-11-12'; // a Thursday
const set = (date, exercise, weight, reps = 5, more = {}) => newEntry('lift_set', date, { session: 'upper_a', exercise, kind: 'working', weight, reps, seconds: null, side: null, ...more }, Date.parse(date));

/** Six full weeks, trained Monday and Thursday. add(week) gives the pounds on top of the first week. */
function block({ add = (w) => w * 5, lifts = ['Bench', 'Squat', 'Row'], skip = () => false } = {}) {
  const out = [];
  for (let w = 0; w < 6; w += 1) {
    const days = weekDates(today, w - 6);
    for (const d of [days[0], days[3]]) for (const l of lifts) if (!skip(w, d, l)) out.push(set(d, l, 100 + add(w, l)), set(d, l, 100 + add(w, l)));
  }
  return out;
}
const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('suggests after six trained weeks with most main lifts going up', () => {
  const s = deloadSuggestion(block(), today, emptyDeload());
  assert.equal(s.up, 3);
  assert.equal(s.total, 3);
  assert.equal(s.from, 117);
  assert.equal(s.to, 146);
});

test('stays quiet with too little data, a missed week, one training day, or no progress', () => {
  assert.equal(deloadSuggestion([], today), null);
  assert.equal(deloadSuggestion(block({ skip: (w) => w < 1 }), today), null); // wiped or missed first week
  assert.equal(deloadSuggestion(block({ skip: (w) => w === 3 }), today), null);
  assert.equal(deloadSuggestion(block({ skip: (w, d) => w === 2 && d === weekDates(today, -4)[3] }), today), null);
  assert.equal(deloadSuggestion(block({ add: () => 0 }), today), null);
  assert.equal(deloadSuggestion(block({ add: (w) => -w * 5 }), today), null);
  assert.equal(deloadSuggestion(block({ lifts: ['Bench'] }), today), null); // one lift is not "most lifts"
  assert.equal(deloadSuggestion(block({ lifts: ['A', 'B', 'C', 'D'], add: (w, l) => (l < 'C' ? w * 5 : 0) }), today), null); // half is not most
});

test('this week does not count, and deleted, warm-up and assisted sets are ignored', () => {
  const list = block();
  assert.ok(deloadSuggestion([...list, set(today, 'Bench', 20)], today));
  assert.equal(deloadSuggestion(list.map((e) => ({ ...e, deletedAt: 1 })), today), null);
  assert.equal(deloadSuggestion(list.map((e) => ({ ...e, data: { ...e.data, kind: 'warmup' } })), today), null);
  assert.equal(deloadSuggestion(list.map((e) => ({ ...e, data: { ...e.data, load: 'assisted' } })), today), null);
});

test('a week that was already light, or a lighter week inside the six, means no suggestion', () => {
  const light = weekDates(today, -3);
  const list = block().map((e) => (e.date >= light[0] && e.date <= light[6] ? { ...e, data: { ...e.data, reps: 2 } } : e));
  assert.equal(deloadSuggestion(list, today), null);
  assert.equal(deloadSuggestion(block(), today, { start: light[0], end: light[6], dismissedOn: null }), null);
  const before = weekDates(today, -7);
  assert.ok(deloadSuggestion(block(), today, { start: before[0], end: before[6], dismissedOn: null }));
});

test('Not now hides it for 14 days', () => {
  const st = dismissDeload(emptyDeload(), today);
  assert.equal(deloadSuggestion(block(), today, st), null);
  assert.equal(isHidden(st, addDays(today, 13)), true);
  assert.equal(isHidden(st, addDays(today, 14)), false);
});

test('a lighter week is 7 days from today and can end early', () => {
  const st = startDeload(today);
  assert.equal(isActive(st, today), true);
  assert.equal(isActive(st, addDays(today, 6)), true);
  assert.equal(isActive(st, addDays(today, 7)), false);
  const third = addDays(today, 2);
  assert.equal(isActive(endDeload(st, third), third), false);
  assert.equal(endDeload(st, third).end, addDays(today, 1));
  assert.deepEqual(endDeload(st, today), { start: null, end: null, dismissedOn: today });
});

test('storage: round trip, corrupt values and refusals are safe', () => {
  const s = mem();
  assert.equal(saveDeload(s, startDeload(today)), true);
  assert.deepEqual(loadDeload(s), startDeload(today));
  for (const bad of ['{', 'null', '[]', '"x"', '{"start":"2026-13-40","end":5}', '{"start":"2026-11-12","end":"2027-11-12"}']) {
    assert.deepEqual(loadDeload(mem({ [DELOAD_KEY]: bad })), emptyDeload(), bad);
  }
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.deepEqual(loadDeload(blocked), emptyDeload());
  assert.equal(saveDeload(blocked, startDeload(today)), false);
  assert.equal(normalizeDeload({ dismissedOn: '2026-11-01' }).dismissedOn, '2026-11-01');
});

test('lighterWeight is about 90% on the 2.5 lb step, never above the weight', () => {
  assert.equal(lighterWeight(200), 180);
  assert.equal(lighterWeight(185), 167.5);
  assert.equal(lighterWeight(5), 5);
  assert.equal(lighterWeight(1), 1);
});

test('prefill: lower during the week without stacking, usual weight after it', () => {
  const st = startDeload(today);
  const old = set(addDays(today, -3), 'Bench', 200);
  assert.equal(prefillFor([old], null, 'Bench', emptyDeload(), today).weight, 200);
  assert.deepEqual([prefillFor([old], null, 'Bench', st, today).weight, prefillFor([old], null, 'Bench', st, today).mode], [180, 'light']);
  const during = set(today, 'Bench', 180);
  const day2 = prefillFor([old, during], null, 'Bench', st, addDays(today, 3));
  assert.equal(day2.weight, 180); // not 162.5
  assert.equal(day2.last.weight, 180);
  const later = addDays(today, 9);
  const after = prefillFor([old, during], null, 'Bench', st, later);
  assert.deepEqual([after.weight, after.mode], [200, 'after']);
  assert.equal(prefillFor([old, during, set(later, 'Bench', 205)], null, 'Bench', st, later).mode, null);
});

test('prefill: works from kept stats, and leaves assisted and bodyweight sets alone', () => {
  const st = startDeload(today);
  const kept = (date) => ({ lastLifts: { Bench: { date, weight: 200, reps: 5 } } });
  assert.equal(prefillFor([], kept('2026-11-01'), 'Bench', st, today).weight, 180);
  assert.equal(prefillFor([], kept(today), 'Bench', st, today).weight, 200); // nothing older left: as logged
  assert.equal(prefillFor([set('2026-11-01', 'Dip', 40, 5, { load: 'assisted' })], null, 'Dip', st, today).mode, null);
  assert.equal(prefillFor([set('2026-11-01', 'Dip', null, 8)], null, 'Dip', st, today).weight, null);
  assert.equal(prefillFor([], null, 'Bench', st, today).last, null);
});

test('card and note: real numbers, escaped names, right actions', () => {
  const state = { entries: block({ lifts: ['<b>Bench</b>', 'Squat'] }), deload: emptyDeload() };
  const html = deloadCard(state, today);
  assert.match(html, /6 weeks in a row and all 2 of your main lifts went up/);
  assert.match(html, /data-action="deloadStart"/);
  assert.match(html, /data-action="deloadDismiss"/);
  assert.ok(!html.includes('<b>Bench'));
  assert.match(deloadCard({ entries: [], deload: startDeload(today) }, today), /Lighter week until Wednesday, Nov 18[\s\S]*data-action="deloadEnd"/);
  assert.equal(deloadCard({ entries: [] }, today), '');
  assert.match(deloadNote(prefillFor([set('2026-11-01', 'Bench', 200)], null, 'Bench', startDeload(today), today)), /Starts at 180 lb instead of 200 lb/);
  assert.equal(deloadNote({ mode: null }), '');
});

test('actions start, end, dismiss and undo, and never touch entries', () => {
  const store = mem();
  globalThis.localStorage = store;
  const entries = block();
  const copy = JSON.stringify(entries);
  const state = { entries };
  const a = createWorkoutExtrasActions({ state, today: () => today });
  a.deloadStart();
  assert.equal(isActive(loadDeload(store), today), true);
  assert.equal(state.undo.action, 'deloadUndo');
  a.deloadUndo();
  assert.deepEqual(state.deload, emptyDeload());
  assert.deepEqual(loadDeload(store), emptyDeload());
  a.deloadDismiss();
  assert.equal(state.deload.dismissedOn, today);
  a.deloadUndo();
  a.deloadStart();
  a.deloadEnd();
  assert.equal(isActive(state.deload, today), false);
  a.deloadUndo();
  assert.equal(isActive(state.deload, today), true);
  assert.equal(JSON.stringify(entries), copy);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPlan, commitPlan } from '../src/logic/weekPlan.js';
import { setAreaDays } from '../src/logic/areaPlan.js';
import { notLoggedFor, pastDay } from '../src/logic/notLogged.js';
import { addSkip } from '../src/logic/planSkips.js';
import { newEntry } from '../src/logic/entries.js';

// 2026-12-21 Mon ... 2026-12-27 Sun.
const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';
const THU = '2026-12-24';
const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
const sets = (date, session, kind = 'working') => newEntry('lift_set', date, { session, exercise: 'x', kind, weight: 10, reps: 5 }, 1);
const learn = (date, area) => newEntry('session', date, { area, type: 'practice', minutes: 20, metric: null, metricLabel: '', focus: '', notes: '' }, 1);

const plan = () => commitPlan(emptyPlan(), MON, { 1: [{ session: 'upper_a' }], 2: [{ session: 'lower' }], 3: [{ session: '__quick:push' }] },
  setAreaDays({}, 'Guitar', [1, 2], { minutes: 30 }).areas);

test('only past planned days with nothing logged are listed; today and future are not', () => {
  const r = notLoggedFor(plan(), [], dates, WED, null);
  assert.deepEqual(r.map((x) => [x.date, x.kind, x.label]), [
    [MON, 'workout', 'Upper A'], [MON, 'area', 'Guitar'], [TUE, 'workout', 'Lower'], [TUE, 'area', 'Guitar'],
  ]);
});

test('a working set in the planned session, or any area session, marks it done', () => {
  const e = [sets(MON, 'upper_a'), learn(MON, 'Guitar'), sets(TUE, 'upper_a')]; // TUE set is the wrong session
  const r = notLoggedFor(plan(), e, dates, WED, null);
  assert.deepEqual(r.map((x) => [x.date, x.kind]), [[TUE, 'workout'], [TUE, 'area']]);
});

test('warm-up sets and deleted entries do not count', () => {
  const e = [sets(MON, 'upper_a', 'warmup'), { ...learn(MON, 'Guitar'), deletedAt: 5 }];
  assert.equal(notLoggedFor(plan(), e, dates, TUE, null).length, 2);
});

test('a quick workout item is done by any quick set that day', () => {
  const e = [sets(WED, '__quick')];
  assert.deepEqual(notLoggedFor(plan(), e, dates, THU, null).filter((x) => x.date === WED), []);
  assert.equal(notLoggedFor(plan(), [], dates, THU, null).filter((x) => x.date === WED).length, 1);
});

test('days on or before wipedThrough read as wiped, not skipped', () => {
  const r = notLoggedFor(plan(), [], dates, WED, MON);
  assert.deepEqual(r.map((x) => [x.date, x.status]), [[MON, 'wiped'], [MON, 'wiped'], [TUE, 'notlogged'], [TUE, 'notlogged']]);
});

test('no plan, or days before the plan starts, list nothing', () => {
  assert.deepEqual(notLoggedFor(emptyPlan(), [], dates, THU, null), []);
  const late = commitPlan(emptyPlan(), WED, { 1: [{ session: 'upper_a' }] });
  assert.deepEqual(notLoggedFor(late, [], dates, THU, null), []);
});

test('a deleted session is treated as unplanned', () => {
  const p = commitPlan(emptyPlan(), MON, { 1: [{ session: 'gone_id' }] });
  assert.deepEqual(notLoggedFor(p, [], dates, WED, null), []);
});

test('a skip reads as skipped, a later entry beats it, and a wiped day stays wiped', () => {
  const skips = addSkip([], { date: MON, kind: 'area', label: 'Guitar' }, WED);
  const guitar = (r) => r.find((x) => x.date === MON && x.label === 'Guitar');
  assert.equal(guitar(notLoggedFor(plan(), [], dates, WED, null, skips)).status, 'skipped');
  assert.equal(guitar(notLoggedFor(plan(), [], dates, WED, null, skips)).minutes, 30);
  assert.equal(guitar(notLoggedFor(plan(), [learn(MON, 'Guitar')], dates, WED, null, skips)), undefined);
  assert.equal(guitar(notLoggedFor(plan(), [], dates, WED, MON, skips)).status, 'wiped');
});

test('pastDay accepts only a real day before today', () => {
  assert.equal(pastDay(MON, WED), MON);
  for (const d of [WED, THU, '2026-02-31', '12/21/2026', '', null, undefined]) assert.equal(pastDay(d, WED), null);
});

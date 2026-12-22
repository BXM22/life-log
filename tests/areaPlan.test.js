import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPlan, commitPlan, normalizePlan, plannedSessionFor, planApplies, summary } from '../src/logic/weekPlan.js';
import {
  plannedAreasFor, areaDaysOf, setAreaDays, clearAreaDay, renameAreaIn, dropAreaIn, isAreaDone, areaSummary, plannedLine,
} from '../src/logic/areaPlan.js';
import { newEntry } from '../src/logic/entries.js';

// 2026-12-21 is a Monday, 2026-12-22 a Tuesday.
const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';

const withGuitar = () => commitPlan(emptyPlan(), TUE, undefined, setAreaDays({}, 'Guitar', [1, 2], { minutes: 30 }).areas);

test('an area plan alone leaves Workout on the built-in week', () => {
  const p = withGuitar();
  assert.equal(planApplies(p, TUE), false);
  assert.deepEqual(plannedSessionFor(p, TUE), { planned: false, id: null });
  assert.equal(summary(p, TUE), 'Not set');
});

test('plannedAreasFor lists the items for that weekday from the newest version', () => {
  const p = withGuitar();
  assert.deepEqual(plannedAreasFor(p, TUE), [{ area: 'Guitar', minutes: 30, note: '' }]);
  assert.deepEqual(plannedAreasFor(p, WED), []);
  assert.deepEqual(plannedAreasFor(p, MON), []); // before the plan starts
});

test('Workout edits keep the area plan and area edits keep the Workout plan', () => {
  let p = commitPlan(emptyPlan(), TUE, { 4: [{ session: 'lower' }] });
  p = commitPlan(p, TUE, undefined, setAreaDays({}, 'Coding', [3], { minutes: 45, note: 'Kata' }).areas);
  assert.equal(planApplies(p, TUE), true);
  assert.deepEqual(plannedAreasFor(p, WED), [{ area: 'Coding', minutes: 45, note: 'Kata' }]);
  p = commitPlan(p, TUE, {});
  assert.deepEqual(plannedAreasFor(p, WED), [{ area: 'Coding', minutes: 45, note: 'Kata' }]);
});

test('a new day carries the plan forward without touching earlier days', () => {
  let p = withGuitar();
  p = commitPlan(p, WED, undefined, {});
  assert.equal(plannedAreasFor(p, TUE).length, 1); // the version from TUE is untouched
  assert.deepEqual(plannedAreasFor(p, '2026-12-29'), []); // next Tuesday: cleared from WED on
});

test('setAreaDays: one item per area per day, replace on a repeat, minutes optional', () => {
  const a = setAreaDays({}, 'Guitar', [1, 3], { minutes: 30 }).areas;
  const b = setAreaDays(a, 'Guitar', [1], { minutes: 45, note: 'Scales' }).areas;
  assert.deepEqual(areaDaysOf(b, 'Guitar'), { 1: { minutes: 45, note: 'Scales' }, 3: { minutes: 30 } });
  const c = setAreaDays(b, 'Guitar', [5], {}).areas;
  assert.deepEqual(c.Guitar[5], {}); // no target
});

test('setAreaDays refuses bad input', () => {
  assert.match(setAreaDays({}, 'Guitar', [], { minutes: 30 }).error, /day/i);
  assert.match(setAreaDays({}, '', [1], { minutes: 30 }).error, /area/i);
  assert.match(setAreaDays({}, 'Guitar', [1], { minutes: 0 }).error, /minutes/i);
  assert.match(setAreaDays({}, 'Guitar', [1], { minutes: 601 }).error, /minutes/i);
  assert.match(setAreaDays({}, 'Guitar', [1], { minutes: 2.5 }).error, /minutes/i);
});

test('clearAreaDay removes the day and an area with no days', () => {
  const a = setAreaDays({}, 'Guitar', [1, 3], { minutes: 30 }).areas;
  const b = clearAreaDay(a, 'Guitar', 1);
  assert.deepEqual(Object.keys(b.Guitar), ['3']);
  assert.deepEqual(clearAreaDay(b, 'Guitar', 3), {});
});

test('rename moves the items, drop removes them', () => {
  const a = setAreaDays({}, 'Guitar', [1], { minutes: 30 }).areas;
  assert.deepEqual(Object.keys(renameAreaIn(a, 'Guitar', 'Bass')), ['Bass']);
  assert.deepEqual(renameAreaIn(a, 'Guitar', 'guitar'), a); // same name, nothing to do
  assert.deepEqual(dropAreaIn(a, 'Guitar'), {});
  assert.deepEqual(dropAreaIn(a, 'Nope'), a);
});

test('normalizePlan keeps good area items and drops bad ones', () => {
  const p = normalizePlan({ versions: [{ from: TUE, days: null, areas: {
    Guitar: { 1: { minutes: 30, note: ' hi  there ' }, 9: { minutes: 30 }, 2: { minutes: 'x' } },
    '': { 1: {} }, Empty: {}, Bad: 'junk',
  } }] });
  assert.deepEqual(p.versions[0].areas, { Guitar: { 1: { minutes: 30, note: 'hi there' }, 2: {} } });
  assert.equal(p.versions[0].days, null);
});

test('done is derived: a live entry in that area that day', () => {
  const g = newEntry('session', TUE, { area: 'Guitar', type: 'practice', minutes: 20, metric: null, metricLabel: '', focus: '', notes: '' }, 1);
  assert.equal(isAreaDone([g], 'Guitar', TUE), true);
  assert.equal(isAreaDone([g], 'guitar', TUE), true);
  assert.equal(isAreaDone([g], 'Coding', TUE), false);
  assert.equal(isAreaDone([g], 'Guitar', WED), false);
  assert.equal(isAreaDone([{ ...g, deletedAt: 5 }], 'Guitar', TUE), false);
  const legacy = newEntry('guitar', TUE, { minutes: 15, focus: '', best_bpm: null }, 1);
  assert.equal(isAreaDone([legacy], 'Guitar', TUE), true);
});

test('summaries', () => {
  const p = withGuitar();
  assert.equal(areaSummary(p, TUE, 'Guitar'), '2 days a week');
  assert.equal(areaSummary(p, TUE, 'Coding'), 'Not planned');
  const g = newEntry('session', TUE, { area: 'Guitar', type: 'practice', minutes: 20, metric: null, metricLabel: '', focus: '', notes: '' }, 1);
  assert.equal(plannedLine(p, [], TUE), 'Planned: Guitar 30 min');
  assert.equal(plannedLine(p, [g], TUE), '');
  assert.equal(plannedLine(p, [], WED), '');
});

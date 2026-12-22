import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, normalizePlan, hasPlan, versionFor, plannedSessionFor, planApplies, commitPlan, addItem, removeItem,
  seedDays, starterDays, STARTERS, itemCount, summary, setWeekPlan, getWeekPlan, MAX_PER_DAY,
} from '../src/logic/weekPlan.js';
import { sessionForDate, activeSessionId, shownSessionId } from '../src/logic/workout.js';
import { SCHEDULE, getSessions, setTemplate } from '../src/logic/template.js';

// 2026-12-21 is a Monday, 2026-12-22 a Tuesday ... 2026-12-27 a Sunday.
const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';
const THU = '2026-12-24';

const plan1 = () => commitPlan(emptyPlan(), WED, { 4: [{ session: 'lower' }], 6: [{ session: 'upper_b' }] });

test('no plan: nothing applies and the old schedule is used', () => {
  setWeekPlan(emptyPlan());
  assert.equal(hasPlan(getWeekPlan()), false);
  assert.equal(planApplies(getWeekPlan(), TUE), false);
  assert.equal(sessionForDate(TUE, 4), SCHEDULE[2]); // Tuesday = upper_a in the built-in week
});

test('a plan starts on its start date: earlier days keep the old schedule', () => {
  setWeekPlan(plan1());
  assert.equal(sessionForDate(TUE, 4), 'upper_a'); // before the plan started
  assert.equal(sessionForDate(WED, 4), null); // plan exists, Wednesday is rest in the plan
  assert.equal(sessionForDate(THU, 4), 'lower');
  setWeekPlan(emptyPlan());
});

test('editing the plan later does not rewrite earlier days (versions)', () => {
  let p = plan1();
  p = commitPlan(p, '2027-01-04', { 4: [{ session: 'upper_c' }] });
  assert.equal(plannedSessionFor(p, THU).id, 'lower');
  assert.equal(plannedSessionFor(p, '2027-01-07').id, 'upper_c'); // Thursday after the edit
  assert.equal(plannedSessionFor(p, '2027-01-07').planned, true);
});

test('committing twice on the same start date replaces that version', () => {
  let p = commitPlan(emptyPlan(), WED, { 4: [{ session: 'lower' }] });
  p = commitPlan(p, WED, { 4: [{ session: 'upper_a' }] });
  assert.equal(p.versions.length, 1);
  assert.equal(plannedSessionFor(p, THU).id, 'upper_a');
});

test('a cleared plan is a plan with nothing in it, not "no plan"', () => {
  const p = commitPlan(plan1(), THU, {});
  assert.equal(hasPlan(p), true);
  assert.equal(plannedSessionFor(p, THU).planned, true);
  assert.equal(plannedSessionFor(p, THU).id, null);
});

test('the plan beats the "Set active" flag; with no plan the flag still wins', () => {
  setTemplate(getSessions().map((s) => ({ ...s, active: s.id === 'upper_b' })));
  setWeekPlan(emptyPlan());
  assert.equal(activeSessionId(null, THU, 4), 'upper_b'); // no plan: unchanged behaviour
  assert.equal(shownSessionId(null, THU, 4), 'upper_b'); // Today now agrees with Workout
  setWeekPlan(plan1());
  assert.equal(activeSessionId(null, THU, 4), 'lower'); // plan wins
  assert.equal(shownSessionId(null, WED, 4), null); // plan rest day: Today shows no workout
  assert.equal(activeSessionId(null, WED, 4), 'upper_a'); // Workout tab keeps its fallback on rest days
  assert.equal(activeSessionId('upper_c', THU, 4), 'upper_c'); // today's switch still wins
  setWeekPlan(emptyPlan());
  setTemplate(null);
});

test('a planned session that was deleted falls back like a deleted scheduled one', () => {
  setWeekPlan(commitPlan(emptyPlan(), MON, { 4: [{ session: 'c-gone' }] }));
  assert.equal(shownSessionId(null, THU, 4), null);
  assert.equal(activeSessionId(null, THU, 4), 'upper_a');
  setWeekPlan(emptyPlan());
});

test('quick workouts can be planned', () => {
  setWeekPlan(commitPlan(emptyPlan(), MON, { 1: [{ session: '__quick:full' }] }));
  assert.equal(shownSessionId(null, MON, 4), '__quick:full');
  setWeekPlan(emptyPlan());
});

test('addItem adds to several days and rejects a day that already has a session (one per day)', () => {
  const r = addItem({}, [1, 3], 'upper_a', 'warm up first');
  assert.deepEqual(r.days[1], [{ session: 'upper_a', note: 'warm up first' }]);
  assert.deepEqual(r.days[3], [{ session: 'upper_a', note: 'warm up first' }]);
  assert.match(addItem(r.days, [3, 5], 'lower').error, /already has/i);
  assert.equal(addItem({}, [], 'lower').error, 'Pick at least one day.');
  assert.equal(addItem({}, [1], '').error, 'Pick a session.');
});

test('addItem trims and caps the note and never exceeds the per-day cap', () => {
  assert.equal(addItem({}, [1], 'lower', 'x'.repeat(200)).days[1][0].note.length, 80);
  const full = { 1: Array.from({ length: MAX_PER_DAY }, () => ({ session: 'lower' })) };
  assert.match(addItem(full, [1], 'lower', '', { onePerDay: false }).error, /most a day/i);
});

test('removeItem empties a day', () => {
  assert.deepEqual(removeItem({ 1: [{ session: 'lower' }], 2: [{ session: 'upper_a' }] }, 1), { 2: [{ session: 'upper_a' }] });
});

test('seedDays turns the weekday map into plan days; starters are valid', () => {
  assert.deepEqual(seedDays({ 2: 'upper_a', 4: 'lower' }), { 2: [{ session: 'upper_a' }], 4: [{ session: 'lower' }] });
  assert.equal(itemCount(seedDays(SCHEDULE)), 4);
  assert.deepEqual(STARTERS.map((s) => s.id), ['ul4', 'ul3', 'fb3', 'ppl', 'blank']);
  assert.equal(itemCount(starterDays('ul4')), 4);
  assert.equal(itemCount(starterDays('ul3')), 3);
  assert.equal(itemCount(starterDays('fb3')), 3);
  assert.equal(itemCount(starterDays('blank')), 0);
  assert.equal(starterDays('nope'), null);
});

test('summary counts sessions a week', () => {
  assert.equal(summary(plan1(), WED), '2 sessions a week');
  assert.equal(summary(emptyPlan(), WED), 'Not set');
  assert.equal(summary(commitPlan(emptyPlan(), WED, {}), WED), 'Nothing planned');
});

test('normalizePlan keeps only good data and sorts versions', () => {
  const p = normalizePlan({ versions: [
    { from: '2027-01-01', days: { 1: [{ session: 'lower', note: 5 }], 9: [{ session: 'x' }] } },
    { from: 'bad', days: {} },
    { from: '2026-12-01', days: { 0: [{ session: 'upper_c' }, { nope: true }] } },
  ] });
  assert.deepEqual(p.versions.map((v) => v.from), ['2026-12-01', '2027-01-01']);
  assert.deepEqual(p.versions[1].days, { 1: [{ session: 'lower' }] });
  assert.deepEqual(p.versions[0].days, { 0: [{ session: 'upper_c' }] });
  assert.deepEqual(normalizePlan(null), { versions: [] });
  assert.deepEqual(normalizePlan('junk'), { versions: [] });
  assert.equal(versionFor(p, '2026-11-30'), null);
});

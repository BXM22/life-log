// Skip and Log it on History: the rows in weekPanel.js and their actions.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const { createHistoryActions } = await import('../src/ui/historyActions.js');
const { weekPanel } = await import('../src/ui/weekPanel.js');
const { emptyPlan, commitPlan, setWeekPlan } = await import('../src/logic/weekPlan.js');
const { setAreaDays } = await import('../src/logic/areaPlan.js');
const { SKIPS_KEY } = await import('../src/logic/planSkips.js');

const MON = '2026-12-21';
const WED = '2026-12-23';
const el = (dataset) => ({ dataset });

function make(extra = {}) {
  store.clear();
  setWeekPlan(commitPlan(emptyPlan(), MON, { 1: [{ session: 'upper_a' }] }, setAreaDays({}, 'Guitar', [1], { minutes: 30 }).areas));
  const state = { tab: 'history', entries: [], habits: [], areas: [{ name: 'Guitar', metricLabel: 'Best BPM' }], ...extra };
  return { state, a: createHistoryActions({ state, today: () => WED, saveEntries: async () => {} }) };
}

test('an area row offers Log it and Skip, a workout row only Skip, each naming item and day', () => {
  const { state } = make();
  const h = weekPanel(state, WED);
  assert.match(h, /data-action="nlLog" data-date="2026-12-21" data-area="Guitar" data-min="30" aria-label="Log it: Guitar, Monday, December 21"/);
  assert.match(h, /aria-label="Skip: Guitar, Monday, December 21"/);
  assert.match(h, /aria-label="Skip: Upper A, Monday, December 21"/);
  assert.equal(h.match(/data-action="nlLog"/g).length, 1);
});

test('a wiped day has no actions', () => {
  const { state } = make({ stats: { wipedThrough: MON } });
  const h = weekPanel(state, WED);
  assert.match(h, /Not on this phone/);
  assert.doesNotMatch(h, /data-action="nl/);
});

test('skip marks the row, stores it, touches no entries, and undoes from the row or the toast', () => {
  const { state, a } = make();
  const item = { date: MON, kind: 'area', label: 'Guitar' };
  a.nlSkip(el(item));
  assert.match(weekPanel(state, WED), /<b>Guitar<\/b><small>Skipped<\/small>.*data-action="nlUnskip"/);
  assert.equal(state.msg, 'Skipped Guitar on Monday.');
  assert.equal(state.undo.msg, state.msg);
  assert.deepEqual(state.entries, []);
  assert.match(store.get(SKIPS_KEY), /guitar/);
  a[state.undo.action](el({ action: 'nlUnskip' })); // the toast button carries no item
  assert.deepEqual(state.planSkips, []);
  a.nlSkip(el(item));
  a.nlUnskip(el(item));
  assert.doesNotMatch(weekPanel(state, WED), /nlUnskip/);
});

test('Log it opens Learn filled in for that day and keeps typed focus and notes', () => {
  const { state, a } = make({ learn: { area: 'Coding', type: 'study', draft: { minutes: '5', metric: '99', focus: 'songs', notes: '' } }, editId: 'x' });
  a.nlLog(el({ date: MON, area: 'guitar', min: '30' }));
  assert.equal(state.tab, 'today');
  assert.equal(state.todayWin, 'learn');
  assert.equal(state.editId, null);
  assert.equal(state.learn.area, 'Guitar');
  assert.equal(state.learn.date, MON);
  assert.deepEqual(state.learn.draft, { focus: 'songs', notes: '', minutes: '30', metric: '' });
  assert.equal(state.learn.more, true);
});

test('Log it refuses an area that is gone and a day that is not in the past', () => {
  const { state, a } = make();
  a.nlLog(el({ date: MON, area: 'Piano', min: '' }));
  assert.match(state.msg, /not in Learn/);
  a.nlLog(el({ date: WED, area: 'Guitar', min: '' }));
  assert.equal(state.tab, 'history');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL_IDS, SECTION_IDS } from '../src/logic/appearance.js';
import { GOALS, SECTION_NAMES, layoutFor, customLayout, leadFacts } from '../src/logic/goals.js';
import { QUICK_KINDS } from '../src/logic/quickAdd.js';
import { newEntry } from '../src/logic/entries.js';
import { logicalDate } from '../src/logic/dates.js';
import { todayView } from '../src/ui/todayView.js';
import { createTodayActions } from '../src/ui/todayActions.js';

const DAY = '2026-12-07';

test('every goal lists every section once and opens a real Quick add kind', () => {
  assert.deepEqual(Object.keys(GOALS), GOAL_IDS);
  for (const g of Object.values(GOALS)) {
    assert.deepEqual([...g.order].sort(), [...SECTION_IDS].sort());
    assert.ok(g.hidden.every((id) => SECTION_IDS.includes(id)));
    assert.ok(QUICK_KINDS.some(([k]) => k === g.quick));
  }
  assert.deepEqual(Object.keys(SECTION_NAMES).sort(), [...SECTION_IDS].sort());
});

test('layoutFor: no appearance is Balanced; a custom layout wins for order and hidden, the goal keeps lead and quick', () => {
  assert.deepEqual(layoutFor(undefined), { order: GOALS.balanced.order, hidden: [], lead: null, quick: 'weight' });
  const l = layoutFor({ goal: 'learning', layout: { order: ['notes'], hidden: ['notes'] } });
  assert.equal(l.order[0], 'notes');
  assert.equal(l.order.length, SECTION_IDS.length);
  assert.deepEqual([l.hidden, l.lead, l.quick], [['notes'], 'learn', 'session']);
  l.order.pop(); // a copy: changing it never changes the preset
  assert.equal(GOALS.learning.order.length, SECTION_IDS.length);
});

test('customLayout is null when it matches the goal', () => {
  const { order, hidden } = GOALS.fitness;
  assert.equal(customLayout('fitness', order, [...hidden].reverse()), null);
  assert.deepEqual(customLayout('balanced', order, hidden), { order, hidden });
});

test('leadFacts: protein of the target, minutes with weekly goals only when stored, habits', () => {
  const meal = newEntry('meal', DAY, { mealType: 'Lunch', name: 'x', protein_g: 40 }, 1);
  assert.deepEqual(leadFacts('protein', { entries: [meal] }, DAY), { text: '40 of 160 g protein today', side: '120 g to go', share: 0.25 });
  const s = newEntry('session', DAY, { area: 'Guitar', type: 'practice', minutes: 45, metric: null, metricLabel: '', focus: '', notes: '' }, 1);
  assert.deepEqual(leadFacts('learn', { entries: [s] }, DAY), { text: '45 min learned today', side: '', share: null });
  assert.equal(leadFacts('learn', { entries: [s], areas: [{ name: 'Guitar', weeklyGoal: 30 }, { name: 'Coding', weeklyGoal: 60 }] }, DAY).side, 'Weekly goals 30 of 90 min');
  assert.equal(leadFacts('habits', { entries: [], habits: [] }, DAY), null);
  assert.equal(leadFacts(null, {}, DAY), null);
});

// ---- Today ----
const today = () => logicalDate(Date.now(), 4);
const bare = (over = {}) => ({ entries: [newEntry('weigh_in', today(), { weight_lb: 180 }, 1)], habits: [{ id: 'guitar', name: 'Guitar' }], dayStartHour: 4, planDays: 3, ...over });
const HOOKS = { recent: 'class="recent"', workout: 'wcard"', habits: 'tg-habits"', body: 'tg-body"', sync: 'tg-sync"', log: 'data-win="log"', learn: 'data-win="learn"', notes: 'data-win="notes"' };
const drawn = (html) => Object.entries(HOOKS).filter(([, h]) => html.includes(h)).sort((a, b) => html.indexOf(a[1]) - html.indexOf(b[1])).map(([id]) => id);
const panels = (html) => (html.match(/class="panel prows"/g) || []).length;
const allHidden = { goal: 'balanced', layout: { order: SECTION_IDS, hidden: SECTION_IDS } };

test('Today draws the sections in layout order; Balanced works without state.appearance', () => {
  const html = todayView(bare());
  assert.deepEqual(drawn(html), ['recent', 'workout', 'habits', 'body', 'sync', 'log', 'learn', 'notes']); // work needs Dropbox
  assert.equal(panels(html), 1);
  assert.ok(!html.includes('tl-lead'));
  assert.deepEqual(drawn(todayView(bare({ appearance: { goal: 'fitness' } }))), ['workout', 'body', 'log', 'habits', 'sync', 'recent']);
});

test('only neighboring tiles share a panel', () => {
  const html = todayView(bare({ appearance: { goal: 'learning' } }));
  assert.deepEqual(drawn(html), ['learn', 'notes', 'habits', 'sync', 'workout', 'log', 'body', 'recent']);
  assert.equal(panels(html), 2);
  // An idle Sync between two tiles draws nothing, so they still share one.
  const idle = { goal: 'balanced', layout: { order: ['log', 'sync', 'learn', 'notes'], hidden: [] } };
  assert.equal(panels(todayView(bare({ entries: [], appearance: idle }))), 1);
});

test('the lead line: protein for Fitness; for Habits only when the card is hidden', () => {
  assert.match(todayView(bare({ appearance: { goal: 'fitness' } })), /0 of 160 g protein today/);
  assert.ok(!todayView(bare({ appearance: { goal: 'habits' } })).includes('tl-lead'));
  const off = { goal: 'habits', layout: { order: SECTION_IDS, hidden: ['habits'] } };
  assert.match(todayView(bare({ appearance: off })), /0 of 1 habits done today/);
});

test('everything hidden shows a way to Settings, and Quick add stays', () => {
  const html = todayView(bare({ appearance: allHidden }));
  assert.deepEqual(drawn(html), []);
  assert.match(html, /data-action="stOpen" data-page="layout"/);
  assert.match(html, /data-action="openQuick"/);
});

test('a running quick workout or practice timer shows even when hidden; a finished one does not', () => {
  const run = { day: today(), startAt: Date.now() - 1000, finishedAt: null, session: '__quick' };
  const practice = { startAt: Date.now() - 1000, focus: '', area: 'Guitar', type: 'practice' };
  assert.deepEqual(drawn(todayView(bare({ appearance: allHidden, qwRun: run, practice }))), ['workout', 'learn']);
  assert.deepEqual(drawn(todayView(bare({ appearance: allHidden, qwRun: { ...run, finishedAt: Date.now() }, practice: { ...practice, startAt: null } }))), []);
});

test('Quick add opens on the goal\'s kind', () => {
  const state = {};
  const { openQuick } = createTodayActions({ state });
  openQuick(); assert.equal(state.quick.kind, 'weight');
  state.appearance = { goal: 'habits' };
  openQuick(); assert.equal(state.quick.kind, 'note');
});

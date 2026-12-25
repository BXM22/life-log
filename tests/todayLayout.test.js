import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAppearance, loadAppearance } from '../src/logic/appearance.js';
import { GOALS, layoutFor } from '../src/logic/goals.js';
import { todayLayoutPage, goalAskSheet } from '../src/ui/todayLayoutView.js';
import { createTodayLayoutActions } from '../src/ui/todayLayoutActions.js';

let store;
beforeEach(() => {
  const m = new Map();
  store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } };
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
});
const setup = (appearance = {}) => { const state = { appearance: normalizeAppearance(appearance), msg: '' }; return { state, act: createTodayLayoutActions({ state }) }; };
const move = (section, dir) => ({ dataset: { section, dir } });
const toggle = (section, checked) => ({ dataset: { section }, checked });

test('the page lists sections in order, disables arrows at the ends and names every control', () => {
  const html = todayLayoutPage({ appearance: undefined });
  assert.deepEqual([...html.matchAll(/data-row="(\w+)"/g)].map((m) => m[1]), GOALS.balanced.order);
  assert.equal((html.match(/ disabled>/g) || []).length, 2);
  assert.match(html, /aria-label="Move Recent entries up" disabled/);
  assert.match(html, /aria-label="Move Notes down" disabled/);
  assert.match(html, /aria-label="Show Body and practice" checked/);
  assert.ok(!html.includes('layoutReset'));
});

test('moving swaps neighbors, saves, and offers a reset; moving back drops the custom layout', () => {
  const { state, act } = setup({ goal: 'fitness', palette: 'ocean' });
  act.layoutMove(move('workout', 'up')); // already first
  assert.equal(state.appearance.layout, null);
  act.layoutMove(move('workout', 'down'));
  assert.deepEqual(layoutFor(state.appearance).order.slice(0, 2), ['body', 'workout']);
  assert.deepEqual(layoutFor(state.appearance).hidden, ['learn', 'notes']);
  assert.deepEqual(loadAppearance(store), state.appearance);
  assert.equal(state.appearance.palette, 'ocean');
  assert.match(todayLayoutPage(state), /Reset to Fitness layout/);
  act.layoutMove(move('workout', 'up'));
  assert.equal(state.appearance.layout, null);
});

test('toggle hides and shows; unknown sections are ignored', () => {
  const { state, act } = setup();
  act.layoutToggle(toggle('log', false));
  assert.deepEqual(layoutFor(state.appearance).hidden, ['log']);
  act.layoutToggle(toggle('log', true));
  assert.equal(state.appearance.layout, null);
  act.layoutToggle(toggle('nope', false));
  assert.equal(state.appearance.layout, null);
});

test('reset can be undone from the toast', () => {
  const { state, act } = setup({ goal: 'habits' });
  act.layoutMove(move('habits', 'down'));
  const before = state.appearance;
  act.layoutReset();
  assert.equal(state.appearance.layout, null);
  assert.equal(state.undo.action, 'layoutUndo');
  assert.equal(state.undo.msg, state.msg);
  act.layoutUndo();
  assert.deepEqual(state.appearance, before);
  assert.deepEqual(loadAppearance(store), before);
});

test('setGoal applies at once without a custom layout, and asks with one', () => {
  const { state, act } = setup();
  act.setGoal({ value: 'learning' });
  assert.equal(state.appearance.goal, 'learning');
  act.setGoal({ value: 'nope' });
  assert.equal(state.appearance.goal, 'learning');
  act.layoutToggle(toggle('body', false));
  act.setGoal({ value: 'fitness' });
  assert.equal(state.appearance.goal, 'learning');
  assert.equal(state.goalAsk, 'fitness');
  const html = goalAskSheet(state);
  assert.match(html, /Use the Fitness layout\?/);
  assert.match(html, /Use Fitness layout<\/button>/);
  act.goalAskClose();
  assert.equal(goalAskSheet(state), '');
  assert.equal(state.appearance.goal, 'learning');
});

test('goalKeep changes the goal and keeps the layout; goalUse replaces it', () => {
  const { state, act } = setup();
  act.layoutToggle(toggle('body', false));
  const { order, hidden } = layoutFor(state.appearance);
  act.setGoal({ value: 'fitness' });
  act.goalKeep();
  assert.deepEqual(layoutFor(state.appearance), { order, hidden, lead: 'protein', quick: 'meal' });
  act.setGoal({ value: 'habits' });
  act.goalUse();
  assert.deepEqual([state.appearance.goal, state.appearance.layout, state.goalAsk], ['habits', null, null]);
});

test('goalAskSheet ignores anything that is not a goal', () => {
  for (const v of [undefined, null, 'toString', 'x']) assert.equal(goalAskSheet({ goalAsk: v }), '');
});

test('a refused save keeps the change on screen and says so', () => {
  const { state, act } = setup();
  store.setItem = () => { throw new Error('full'); };
  act.layoutToggle(toggle('log', false));
  assert.deepEqual(layoutFor(state.appearance).hidden, ['log']);
  assert.match(state.msg, /Could not save/);
});

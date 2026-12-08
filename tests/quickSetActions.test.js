import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuickWorkoutActions } from '../src/ui/quickWorkoutActions.js';

const day = '2026-12-07';
const T = Date.parse('2026-12-07T18:00:00-08:00');
const set = (id, weight, reps, at = T) => ({
  id, type: 'lift_set', date: day, updatedAt: at, deletedAt: null,
  data: { session: '__quick', exercise: 'Bench Press', kind: 'working', weight, reps, seconds: null, side: null },
});

function setup({ inputs = {}, entries = [set('a', 135, 8), set('b', 135, 8)], failSave = false } = {}) {
  const state = { entries, pr: { x: 1 } };
  const saved = [];
  const actions = createQuickWorkoutActions({
    state, today: () => day, saveFail: (e) => `Save failed: ${e.message}`, saveTemplate: async () => {},
    saveEntries: async (list) => { if (failSave) throw new Error('disk'); saved.push(...list); },
    inputValue: (id) => inputs[id] ?? '',
  });
  return { state, actions, saved };
}
const btn = (dataset) => ({ dataset });

test('constructs in node without document or localStorage', () => {
  const { state } = setup();
  assert.equal(state.qwRun, null);
});

test('set menu toggles by id and closes edit mode', () => {
  const { state, actions } = setup();
  state.qwEditSet = 'a';
  actions.qwSetMenu(btn({ id: 'b' }));
  assert.equal(state.qwSetMenu, 'b');
  assert.equal(state.qwEditSet, null);
  actions.qwSetMenu(btn({ id: 'a' }));
  assert.equal(state.qwSetMenu, 'a');
  actions.qwSetMenu(btn({ id: 'a' }));
  assert.equal(state.qwSetMenu, null);
  state.qwSetMenu = 'a';
  actions.qwSetMenuClose();
  assert.equal(state.qwSetMenu, null);
});

test('edit opens inline edit mode and closes the menu; cancel leaves it', () => {
  const { state, actions } = setup();
  state.qwSetMenu = 'b'; state.msg = 'old';
  actions.qwEditSet(btn({ id: 'b' }));
  assert.equal(state.qwEditSet, 'b');
  assert.equal(state.qwSetMenu, null);
  assert.equal(state.msg, '');
  actions.qwEditCancel();
  assert.equal(state.qwEditSet, null);
});

test('save edit changes the set, clears edit mode and says which set', async () => {
  const { state, actions, saved } = setup({ inputs: { 'w-0': '145', 'r-0': '6' } });
  state.qwEditSet = 'b';
  await actions.qwSaveSet(btn({ id: 'b', n: '2', i: '0' }));
  const b = state.entries.find((e) => e.id === 'b');
  assert.equal(b.data.weight, 145);
  assert.equal(b.data.reps, 6);
  assert.ok(b.updatedAt > T);
  assert.equal(saved.length, 1);
  assert.equal(state.qwEditSet, null);
  assert.equal(state.pr, null);
  assert.equal(state.msg, 'Set 2 updated.');
  assert.equal(state.entries.find((e) => e.id === 'a').data.weight, 135); // the other set is untouched
});

test('invalid edit (0 reps) shows the error and keeps edit mode', async () => {
  const { state, actions, saved } = setup({ inputs: { 'w-0': '145', 'r-0': '0' } });
  state.qwEditSet = 'b';
  await actions.qwSaveSet(btn({ id: 'b', n: '2', i: '0' }));
  assert.ok(state.msg.length > 0);
  assert.notEqual(state.msg, 'Set 2 updated.');
  assert.equal(state.qwEditSet, 'b');
  assert.equal(saved.length, 0);
  assert.equal(state.entries.find((e) => e.id === 'b').data.reps, 8);
});

test('a failed save keeps edit mode and shows the save error', async () => {
  const { state, actions } = setup({ inputs: { 'w-0': '145', 'r-0': '6' }, failSave: true });
  state.qwEditSet = 'b';
  await actions.qwSaveSet(btn({ id: 'b', n: '2', i: '0' }));
  assert.equal(state.msg, 'Save failed: disk');
  assert.equal(state.qwEditSet, 'b');
  assert.equal(state.entries.find((e) => e.id === 'b').data.weight, 135);
});

test('delete tombstones one set and offers Undo with the original set', async () => {
  const { state, actions, saved } = setup();
  state.qwSetMenu = 'b';
  await actions.qwDeleteSet(btn({ id: 'b', n: '2' }));
  const b = state.entries.find((e) => e.id === 'b');
  assert.ok(b.deletedAt);
  assert.equal(saved.length, 1);
  assert.equal(state.entries.find((e) => e.id === 'a').deletedAt, null);
  assert.equal(state.qwSetMenu, null);
  assert.equal(state.qwEditSet, null);
  assert.equal(state.pr, null);
  assert.equal(state.msg, 'Set 2 removed.');
  assert.equal(state.undo.action, 'qwRestoreSet');
  assert.equal(state.undo.msg, 'Set 2 removed.');
  assert.equal(state.undo.entry.deletedAt, null);
  assert.equal(state.undo.entry.updatedAt, T);
});

test('restore brings the set back, stamped after the tombstone', async () => {
  // Stamped in the future so delete and restore both land on the updatedAt + 1 floor, not on Date.now().
  const future = Date.now() + 60_000;
  const { state, actions } = setup({ entries: [set('a', 135, 8, future)] });
  await actions.qwDeleteSet(btn({ id: 'a', n: '1' }));
  const tomb = state.entries[0];
  await actions.qwRestoreSet();
  const back = state.entries[0];
  assert.equal(back.deletedAt, null);
  assert.ok(back.updatedAt > tomb.updatedAt);
  assert.deepEqual(back.data, tomb.data);
  assert.equal(state.undo, null);
  assert.equal(state.msg, 'Set restored.');
});

test('restore with no undo entry does nothing', async () => {
  const { state, actions, saved } = setup();
  await actions.qwRestoreSet();
  assert.equal(saved.length, 0);
  assert.equal(state.undo, null);
});

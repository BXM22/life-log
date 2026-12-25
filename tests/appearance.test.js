import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAppearance, normalizeLayout, loadAppearance, saveAppearance, DEFAULT_APPEARANCE, SECTION_IDS, APPEARANCE_KEY } from '../src/logic/appearance.js';

test('appearance: missing, corrupt or blocked storage gives the defaults', () => {
  assert.deepEqual(normalizeAppearance(null), DEFAULT_APPEARANCE);
  assert.deepEqual(normalizeAppearance({ palette: 'neon', goal: 7, layout: 'x', onboarded: 'yes' }), DEFAULT_APPEARANCE);
  assert.deepEqual(loadAppearance({ getItem: () => '{' }), DEFAULT_APPEARANCE);
  assert.deepEqual(loadAppearance({ getItem: () => { throw new Error('blocked'); } }), DEFAULT_APPEARANCE);
});

test('appearance: a saved layout drops unknown sections and appends new ones, shown', () => {
  const l = normalizeLayout({ order: ['learn', 'gone', 'habits', 'learn'], hidden: ['habits', 'gone', 'recent'] });
  assert.deepEqual(l.order.slice(0, 2), ['learn', 'habits']);
  assert.deepEqual([...l.order].sort(), [...SECTION_IDS].sort());
  assert.deepEqual(l.hidden, ['habits']); // recent was not in the saved order, so it stays visible
  assert.equal(normalizeLayout({ order: ['gone'] }), null);
});

test('appearance: saves and loads back', () => {
  const m = new Map();
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(saveAppearance(s, { palette: 'ocean', goal: 'fitness', layout: null, onboarded: true }), true);
  assert.ok(m.has(APPEARANCE_KEY));
  assert.equal(loadAppearance(s).palette, 'ocean');
  assert.equal(saveAppearance({ setItem: () => { throw new Error('full'); } }, {}), false);
});

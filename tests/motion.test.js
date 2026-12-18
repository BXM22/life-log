import test from 'node:test';
import assert from 'node:assert/strict';
import { freshFlags } from '../src/ui/motion.js';

const base = { sheet: false, toast: false, tab: 'today' };

test('nothing new means no flags', () => {
  assert.deepEqual(freshFlags(base, { ...base }), []);
});

test('a sheet that was just opened is fresh, one that stays open is not', () => {
  assert.deepEqual(freshFlags(base, { ...base, sheet: true }), ['sheet']);
  assert.deepEqual(freshFlags({ ...base, sheet: true }, { ...base, sheet: true }), []);
});

test('a toast is fresh only the render it first appears in', () => {
  assert.deepEqual(freshFlags(base, { ...base, toast: true }), ['toast']);
  assert.deepEqual(freshFlags({ ...base, toast: true }, { ...base, toast: true }), []);
});

test('switching tab is fresh, the very first render is not', () => {
  assert.deepEqual(freshFlags(base, { ...base, tab: 'history' }), ['tab']);
  assert.deepEqual(freshFlags({ sheet: false, toast: false, tab: '' }, base), []);
});

test('several new things at once are all reported', () => {
  assert.deepEqual(freshFlags(base, { sheet: true, toast: true, tab: 'workout' }), ['sheet', 'toast', 'tab']);
});

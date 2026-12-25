import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowFirstRun } from '../src/logic/firstRun.js';
import { firstRunView } from '../src/ui/firstRunView.js';
import { createFirstRunActions } from '../src/ui/firstRunActions.js';
import { APPEARANCE_KEY, DEFAULT_APPEARANCE } from '../src/logic/appearance.js';

const fresh = (over = {}) => ({ theme: 'system', appearance: { ...DEFAULT_APPEARANCE }, firstRun: { step: 1 }, ...over });

function withStorage(t) {
  const map = new Map();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) } });
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  return { saved: () => JSON.parse(map.get(APPEARANCE_KEY) ?? 'null') };
}

test('shown only on a new install: not onboarded, not seeded, nothing logged', () => {
  const ok = { appearance: DEFAULT_APPEARANCE, seeded: false, entryCount: 0 };
  assert.equal(shouldShowFirstRun(ok), true);
  assert.equal(shouldShowFirstRun({ ...ok, appearance: undefined }), true);
  assert.equal(shouldShowFirstRun({ ...ok, appearance: { ...DEFAULT_APPEARANCE, onboarded: true } }), false);
  assert.equal(shouldShowFirstRun({ ...ok, seeded: true }), false);
  assert.equal(shouldShowFirstRun({ ...ok, entryCount: 3 }), false);
  assert.equal(shouldShowFirstRun(), false);
});

test('every step has a title and its place; Skip until the last step, Back after the first', () => {
  for (const step of [1, 2, 3]) {
    const html = firstRunView(fresh({ firstRun: { step } }));
    assert.equal(/data-action="frSkip"/.test(html), step < 3); // on the last step Skip would undo the choices just made
    assert.match(html, new RegExp(`Step ${step} of 3`));
    assert.match(html, /<h1 id="fr-title" tabindex="-1">/);
    assert.equal(/data-action="frBack"/.test(html), step > 1);
    assert.match(html, step === 3 ? /data-action="frDone"/ : /data-action="frNext"/);
  }
});

test('step 1 offers four goals, step 2 the palettes and the mode', () => {
  const one = firstRunView(fresh());
  assert.equal((one.match(/data-action="frGoal"/g) || []).length, 4);
  assert.match(one, /data-action="frGoal" value="balanced" aria-checked="true" tabindex="0"/);
  const two = firstRunView(fresh({ firstRun: { step: 2 }, appearance: { ...DEFAULT_APPEARANCE, palette: 'mono' } }));
  assert.equal((two.match(/data-action="setPalette"/g) || []).length, 5);
  assert.match(two, /data-action="setPalette" value="mono" aria-checked="true"/);
  assert.match(two, /data-action="setTheme" value="system" aria-pressed="true"/);
});

test('steps stay between 1 and 3; Done keeps the choices and marks onboarded', (t) => {
  const { saved } = withStorage(t);
  const state = fresh();
  const a = createFirstRunActions({ state });
  a.frBack();
  assert.equal(state.firstRun.step, 1);
  a.frGoal({ value: 'learning' });
  a.frGoal({ value: 'nope' });
  assert.equal(saved().goal, 'learning');
  assert.equal(saved().onboarded, false);
  a.frNext(); a.frNext(); a.frNext();
  assert.equal(state.firstRun.step, 3);
  a.frDone();
  assert.equal(state.firstRun, null);
  assert.deepEqual(saved(), { palette: 'expedition', goal: 'learning', layout: null, onboarded: true });
  a.frNext();
  assert.equal(state.firstRun, null);
});

test('Skip restores the default goal, palette and mode, and marks onboarded', (t) => {
  const { saved } = withStorage(t);
  const state = fresh({ theme: 'dark', firstRun: { step: 2 }, appearance: { ...DEFAULT_APPEARANCE, palette: 'ocean', goal: 'habits' } });
  const calls = [];
  createFirstRunActions({ state, syncTheme: () => calls.push(`sync ${state.appearance.palette} ${state.theme}`), persistSettings: () => calls.push('persist') }).frSkip();
  assert.equal(state.firstRun, null);
  assert.deepEqual(saved(), { ...DEFAULT_APPEARANCE, onboarded: true });
  assert.deepEqual(calls, ['persist', 'sync expedition system']);
});

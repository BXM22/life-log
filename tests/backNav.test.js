import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYERS, topLayer, tabSwitchReset, TRANSIENT, PAGES } from '../src/logic/backNav.js';
import { backButton } from '../src/ui/format.js';

test('topLayer: nothing open on a tab main screen', () => {
  assert.equal(topLayer({ tab: 'today' }), null);
  assert.equal(topLayer({ tab: 'workout', restOpen: false, wEx: null }), null);
});

test('topLayer: a menu or sheet closes before the page under it', () => {
  assert.deepEqual(topLayer({ tab: 'workout', wEx: 2, wMenu: 'exercise' }), { field: 'wMenu', action: 'wMenuClose' });
  assert.deepEqual(topLayer({ tab: 'settings', stPage: 'dropbox', stSheet: 'day' }), { field: 'stSheet', action: 'stSheetClose' });
  assert.deepEqual(topLayer({ tab: 'history', histWin: 'entries', editId: 'e1' }), { field: 'editId', action: 'cancelEdit' });
});

test('topLayer: only the current tab counts; wipe uses the Sync layers', () => {
  assert.equal(topLayer({ tab: 'today', histWin: 'entries', wEx: 1 }), null);
  assert.deepEqual(topLayer({ tab: 'wipe', svPage: 'wipe' }), { field: 'svPage', action: 'svBack' });
});

test('topLayer: exercise index 0 still counts as open', () => {
  assert.deepEqual(topLayer({ tab: 'workout', wEx: 0 }), { field: 'wEx', action: 'wCloseEx' });
});

test('every layer field is cleared by a tab tap on its own tab', () => {
  for (const [tab, layers] of Object.entries(LAYERS)) {
    for (const [field] of layers) assert.ok(TRANSIENT.includes(field) || PAGES.includes(field), `${tab}.${field}`);
  }
});

test('switching tabs keeps pages and drafts, closes menus and sheets', () => {
  const state = { tab: 'workout', wEx: 1, wDraft: { 1: { w: '135' } }, wMenu: 'exercise', histWin: 'entries', msg: 'x' };
  const next = { ...state, ...tabSwitchReset(state, 'history') };
  assert.equal(next.tab, 'history');
  assert.equal(next.wEx, 1);
  assert.deepEqual(next.wDraft, { 1: { w: '135' } });
  assert.equal(next.wMenu, null);
  assert.equal(next.histWin, 'entries');
  assert.equal(next.msg, '');
});

test('tapping the current tab goes back to its main screen', () => {
  const state = { tab: 'workout', wEx: 1, restOpen: true, wDraft: { 1: { r: '8' } } };
  const next = { ...state, ...tabSwitchReset(state, 'workout') };
  assert.equal(next.wEx, null);
  assert.equal(next.restOpen, null);
  assert.equal(topLayer(next), null);
  assert.deepEqual(next.wDraft, { 1: { r: '8' } });
  const wipe = { tab: 'wipe', svPage: 'wipe' };
  assert.equal({ ...wipe, ...tabSwitchReset(wipe, 'export') }.svPage, null);
});

test('backButton: chevron plus the parent name, spoken label kept', () => {
  const html = backButton('closeHistWin', 'Back to History');
  assert.match(html, /class="back-link"/);
  assert.match(html, /data-action="closeHistWin"/);
  assert.match(html, /aria-label="Back to History"/);
  assert.match(html, /<span class="back-text">History<\/span>/);
  assert.match(backButton('wCloseEx', 'Back to workout'), />Workout<\/span>/);
});

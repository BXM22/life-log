// F78: the Quick workout live page lets you open a logged set, then edit or delete it. View only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickPage, setChip, setMenu } from '../src/ui/quickWorkoutPage.js';

const day = '2026-12-07';
const T = Date.parse('2026-12-07T18:00:00-08:00');
const set = (exercise, weight, reps, at, extra = {}) => ({
  id: `${exercise}-${at}`, type: 'lift_set', date: day, updatedAt: at, deletedAt: null,
  data: { session: '__quick', exercise, kind: 'working', weight, reps, seconds: null, side: null, ...extra },
});
const bench = [set('Bench press', 135, 8, T - 3000), set('Bench press', 145, 6, T - 2000), set('Bench press', 145, 5, T - 1000)];
const mkState = (over = {}) => ({
  entries: [...bench, set('Row', 95, 10, T - 500)],
  stats: {},
  dayStartHour: 4,
  planDays: 4,
  activities: [],
  wTrims: {},
  rest: { endAt: null, seconds: 90, total: 90 },
  wSession: '__quick',
  wSessionDay: day,
  wExtras: { day, list: [{ name: 'Bench press', mode: 'weighted', target: '3 x 8', warmup: 'none' }, { name: 'Row', mode: 'weighted', target: '3 x 10', warmup: 'none' }] },
  qwRun: { day, startAt: T - 600000, finishedAt: null, session: '__quick' },
  qwSetMenu: null,
  qwEditSet: null,
  ...over,
});
const render = (over) => quickPage(mkState(over), T);
const card = (html, name) => html.slice(html.indexOf(`<article class="qw-ex" aria-label="${name}">`)).split('</article>')[0];

test('each logged set is a button with its action, id and 1-based number', () => {
  const html = render();
  const b = card(html, 'Bench press');
  const chips = [...b.matchAll(/<button type="button" class="qw-set[^"]*"[^>]*>/g)].map((m) => m[0]);
  assert.equal(chips.length, 3);
  bench.forEach((e, k) => {
    assert.match(chips[k], new RegExp(`data-action="qwSetMenu" data-id="${e.id}" data-n="${k + 1}"`));
    assert.match(chips[k], /aria-haspopup="menu" aria-expanded="false"/);
  });
  assert.match(chips[1], /aria-label="Set 2, 145 x 6\. Options"/);
  assert.doesNotMatch(html, /qw-setmenu/);
});

test('the set menu opens only under the card that owns the set', () => {
  const html = render({ qwSetMenu: bench[1].id });
  const b = card(html, 'Bench press');
  assert.equal((html.match(/class="qw-setmenu"/g) ?? []).length, 1);
  assert.match(b, /<div class="qw-setmenu" role="menu" aria-label="Set 2 options">/);
  assert.match(b, /class="qw-set is-open" data-action="qwSetMenu" data-id="Bench press-\d+" data-n="2"[^>]*aria-expanded="true"/);
  assert.match(b, /role="menuitem" data-action="qwEditSet" data-id="[^"]+" data-n="2" data-i="0">Edit set 2</);
  assert.match(b, /is-danger" role="menuitem" data-action="qwDeleteSet" data-id="[^"]+" data-n="2">Delete set 2</);
  assert.match(b, /data-action="qwSetMenuClose">Cancel</);
  assert.doesNotMatch(card(html, 'Row'), /qw-setmenu/);
  // A menu id that isn't in any card shows nothing.
  assert.doesNotMatch(render({ qwSetMenu: 'nope' }), /qw-setmenu/);
});

test('edit mode fills the row from that set, ignores the draft, and saves instead of logging', () => {
  const html = render({ qwEditSet: bench[0].id, wDraft: { 0: { w: '999', r: '1' } } });
  const b = card(html, 'Bench press');
  assert.match(b, /id="w-0"[^>]*value="135"/);
  assert.match(b, /id="r-0"[^>]*value="8"/);
  assert.match(b, /class="qw-set is-editing" data-action="qwSetMenu" data-id="Bench press-\d+" data-n="1"/);
  assert.match(b, /<button class="qw-logbtn" data-action="qwSaveSet" data-id="[^"]+" data-n="1" data-i="0">Save set 1<\/button>/);
  assert.match(b, /<button class="linkbtn qw-editcancel" data-action="qwEditCancel">Cancel<\/button>/);
  assert.doesNotMatch(b, /data-action="logSet"/);
  // The other card is untouched.
  assert.match(card(html, 'Row'), /data-action="logSet" data-kind="working" data-i="1">Log set</);
});

test('without edit mode the row still prefills from the draft and logs', () => {
  const b = card(render({ wDraft: { 0: { w: '150', r: '4' } } }), 'Bench press');
  assert.match(b, /id="w-0"[^>]*value="150"/);
  assert.match(b, /data-action="logSet"/);
  assert.doesNotMatch(b, /qwSaveSet|qw-editbar/);
});

test('helpers: warm-up chip keeps its class, per-side set edits with side locked', () => {
  const warm = set('Squat', 95, 5, T, { kind: 'warmup' });
  assert.match(setChip(warm, 1), /class="qw-set is-warm"/);
  assert.match(setMenu(warm, 4, 2), /data-n="4" data-i="2">Edit set 4</);
  const lunge = set('Lunge', 25, 10, T - 100, { side: 'R' });
  const html = quickPage(mkState({
    entries: [lunge],
    wExtras: { day, list: [{ name: 'Lunge', mode: 'weighted', perSide: true, target: '3 x 10', warmup: 'none' }] },
    qwEditSet: lunge.id,
  }), T);
  assert.match(html, /<select id="sd-0" class="qw-in" disabled><option >L<\/option><option selected>R<\/option>/);
});

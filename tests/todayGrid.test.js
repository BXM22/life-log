import { test } from 'node:test';
import assert from 'node:assert/strict';

// todayGrid.js imports src/logic/todayStats.js (built in parallel). Skip until it is merged.
const mod = await import('../src/ui/todayGrid.js').catch((err) => (err.code === 'ERR_MODULE_NOT_FOUND' ? null : Promise.reject(err)));
const skip = mod ? false : 'src/logic/todayStats.js not present yet';

const DAY = '2026-12-07';
const NOW = new Date(2026, 11, 7, 9).getTime();
const check = (habit, date, done = true) => ({ id: `hc-${habit.toLowerCase()}-${date}`, type: 'habit_check', date, data: { habit, done }, updatedAt: 1 });
const habits = [{ id: 'guitar', name: 'Guitar' }, { id: 'coding', name: 'Coding' }];
const state = (over = {}) => ({ entries: [check('Coding', DAY), check('Coding', '2026-12-06')], habits, stats: null, lastExportAt: null, ...over });

test('renders four cards in the grid', { skip }, () => {
  const html = mod.todayGridHtml(state(), { day: DAY, now: NOW });
  assert.match(html, /^<div class="tg-grid">/);
  for (const c of ['tg-hero', 'tg-body', 'tg-habits', 'tg-sync']) assert.ok(html.includes(`tg-card ${c}`), c);
  assert.ok(html.includes('Monday, Dec 7'));
});

test('habit rows keep the existing toggle action and checked state', { skip }, () => {
  const html = mod.todayGridHtml(state(), { day: DAY, now: NOW });
  assert.match(html, /data-action="toggleHabit" data-habit="coding" checked/);
  assert.match(html, /data-action="toggleHabit" data-habit="guitar" >/);
  assert.ok(html.includes('data-action="openManageHabits"'));
  assert.ok(html.includes('<button class="btn" data-action="syncNow">Sync now</button>'));
  assert.equal((html.match(/class="tg-dot /g) || []).length, 14);
  assert.match(html, /aria-label="Mon: (done|missed|no entry)"/);
});

test('empty habits and missing data show placeholders', { skip }, () => {
  const html = mod.todayGridHtml({ entries: [], habits: [] }, { day: DAY, now: NOW });
  assert.ok(html.includes('No habits yet'));
  assert.ok(html.includes('—'));
});

test('names are escaped', { skip }, () => {
  const html = mod.todayGridHtml(state({ habits: [{ id: 'x"y', name: '<b>' }] }), { day: DAY, now: NOW });
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('data-habit="x&quot;y"'));
});

test('weatherLine is defensive about shape', { skip }, () => {
  assert.equal(mod.weatherLine(null), '');
  assert.equal(mod.weatherLine([1]), '');
  assert.equal(mod.weatherLine({ foo: 1 }), '');
  assert.equal(mod.weatherLine({ temp: 51.6, summary: ' Cloudy ' }), '52° · Cloudy');
  assert.equal(mod.weatherLine({ condition: 'Rain' }), 'Rain');
});

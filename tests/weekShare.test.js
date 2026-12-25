import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveWeek, weekFile, importWeek, MAX_WEEKS, MAX_WEEK_FILE, MAX_WEEK_NAME } from '../src/logic/savedWeeks.js';
import { createPlanActions } from '../src/ui/planActions.js';
import { weeksSheet } from '../src/ui/planWeeksView.js';

const days = { 1: [{ session: 'upper_a' }], 3: [{ session: 'lower', note: 'heavy' }] };
const areas = { Guitar: { 1: { minutes: 30 } } };
const one = () => saveWeek([], 'Busy week', { days, areas }, 100).list;
const file = (week, more = {}) => JSON.stringify({ kind: 'life-log-week', version: 1, week, ...more });

test('a shared week comes back whole, with a new id and a free name', () => {
  const list = one();
  const f = weekFile(list[0]);
  assert.equal(f.name, 'life-log-week-busy-week.json');
  assert.deepEqual(Object.keys(JSON.parse(f.text)), ['kind', 'version', 'week']);
  const r = importWeek(list, f.text, 200);
  assert.equal(r.week.name, 'Busy week (2)');
  assert.notEqual(r.week.id, list[0].id);
  assert.deepEqual([r.week.days, r.week.areas, r.week.updatedAt], [days, areas, 200]);
  assert.equal(importWeek(r.list, f.text, 300).week.name, 'Busy week (3)');
  assert.equal(importWeek([], f.text, 300).week.name, 'Busy week');
});

test('file names are plain and long names stay inside the limit', () => {
  assert.equal(weekFile({ ...one()[0], name: '../Été & <b>' }).name, 'life-log-week-ete-b.json');
  assert.equal(weekFile({ ...one()[0], name: '週' }).name, 'life-log-week-plan.json');
  const long = 'x'.repeat(MAX_WEEK_NAME);
  const list = saveWeek([], long, { days, areas }, 1).list;
  const r = importWeek(list, file({ name: `${long}yy`, days }), 2);
  assert.ok(r.week.name.length <= MAX_WEEK_NAME && r.week.name.endsWith(' (2)'));
});

test('bad files get a plain reason and change nothing', () => {
  for (const t of ['', 'nope', 'null', '[]', '5', '{}', JSON.stringify({ kind: 'other', version: 1 })]) assert.match(importWeek([], t).error, /not a saved week/, t);
  assert.match(importWeek([], JSON.stringify({ schemaVersion: 1, entries: [] })).error, /full backup/);
  assert.match(importWeek([], file({ name: 'A', days }, { version: 2 })).error, /different version/);
  for (const w of [undefined, null, 'x', {}, { name: 'A', days: 'x', areas: 7 }, { name: 'A', days: { 9: [{ session: 'a' }], 1: [{}, null, { session: 5 }] } }]) {
    assert.match(importWeek([], file(w)).error, /nothing planned/);
  }
  let full = [];
  for (let i = 0; i < MAX_WEEKS; i += 1) full = saveWeek(full, `W${i}`, { days, areas }, i).list;
  assert.match(importWeek(full, file({ name: 'A', days })).error, /30/);
});

test('contents are cleaned: unknown fields, long notes and huge lists do not get in', () => {
  const w = importWeek([], file({
    name: { a: 1 }, evil: 1, id: 'keep-me',
    days: { 1: Array.from({ length: 50 }, () => ({ session: 'upper_a', note: 'n'.repeat(500), extra: 1 })), 2: [{ session: 's'.repeat(5000) }], 3: [{ session: 'lower', note: { x: 1 } }] },
  })).week;
  assert.equal(w.name, 'Shared week');
  assert.deepEqual(Object.keys(w).sort(), ['areas', 'days', 'id', 'name', 'updatedAt']);
  assert.notEqual(w.id, 'keep-me');
  assert.equal(w.days[1].length, 10);
  assert.deepEqual(Object.keys(w.days[1][0]), ['session', 'note']);
  assert.equal(w.days[1][0].note.length, 80);
  assert.equal(w.days[2], undefined);
  assert.deepEqual(w.days[3], [{ session: 'lower' }]);
});

let picked;
let state;
let saved;
let downloads;
let a;
const setNav = (nav) => Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
beforeEach(() => {
  picked = null; saved = []; downloads = [];
  globalThis.document = { getElementById: (id) => (id === 'weekFile' ? { files: picked ? [picked] : [] } : null) };
  state = { storageOk: true };
  a = createPlanActions({ state, today: () => '2026-11-12', savePlans: async () => {}, saveWeeks: async (l) => { saved.push(l); }, saveFail: () => 'failed', download: (f) => downloads.push(f) });
  state.weeks = one();
  setNav({});
});
const fake = (text, size = text.length) => ({ size, text: async () => text });

test('weekShare shares when it can, downloads when it cannot, and stays quiet on cancel', async () => {
  const el = { dataset: { id: state.weeks[0].id } };
  await a.weekShare(el);
  assert.equal(downloads[0].name, 'life-log-week-busy-week.json');
  const shared = [];
  setNav({ canShare: () => true, share: async (x) => { shared.push(x); } });
  await a.weekShare(el);
  assert.equal(shared[0].files[0].name, 'life-log-week-busy-week.json');
  assert.equal(downloads.length, 1);
  setNav({ canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } });
  await a.weekShare(el);
  assert.equal(state.msg, '');
  assert.equal(downloads.length, 1);
  setNav({ canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } });
  await a.weekShare(el);
  assert.equal(downloads.length, 2);
});

test('weekImport reads the chosen file, checks its size, saves first and names what is missing', async () => {
  await a.weekImport();
  assert.match(state.planErr, /Choose a file/);
  picked = { size: MAX_WEEK_FILE + 1, text: async () => { throw new Error('should not be read'); } };
  await a.weekImport();
  assert.match(state.planErr, /too big/);
  picked = fake('nope');
  await a.weekImport();
  assert.match(state.planErr, /not a saved week/);
  assert.equal(saved.length, 0);
  picked = fake(file({ name: 'From Sam', days: { 1: [{ session: 'c-gone' }], 2: [{ session: 'upper_a' }] } }));
  await a.weekImport();
  assert.equal(state.planErr, '');
  assert.equal(state.weeks[0].name, 'From Sam');
  assert.equal(saved.length, 1);
  assert.match(state.msg, /Added From Sam\. 1 session uses a template not on this phone/);
});

test('the sheet offers both actions and escapes an imported name', () => {
  state.weeks = importWeek([], file({ name: '<img src=x>', days })).list;
  const html = weeksSheet(state);
  assert.match(html, /data-action="weekShare" data-id="/);
  assert.match(html, /data-action="weekImport"/);
  assert.match(html, /id="weekFile"[^>]*type="file"/);
  assert.ok(!html.includes('<img'));
  assert.match(weeksSheet({ weeks: [], planErr: 'Oh <b>' }), /role="alert">Oh &lt;b&gt;/);
});

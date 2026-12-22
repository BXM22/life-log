import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, backupFilename, parseBackup, mergeBackup } from '../src/logic/backup.js';
import { commitPlan, emptyPlan } from '../src/logic/weekPlan.js';
import { saveWeek } from '../src/logic/savedWeeks.js';

const entry = (id, updatedAt, extra = {}) => ({
  id, type: 'weigh_in', date: '2026-11-07', data: { weight_lb: 180 },
  updatedAt, exportedAt: null, exportId: null, deletedAt: null, ...extra,
});
const habit = { id: 'water', name: 'Water' };
const exp = { filename: 'life-log-2026-11-08.md', exportId: 'life-log-2026-11-08', confirmedAt: 5 };

test('filename uses the local date', () => {
  assert.match(backupFilename(new Date(2026, 10, 8, 12).getTime()), /^life-log-backup-2026-11-08\.json$/);
});

test('round trip: build, stringify, parse gives the same data', () => {
  const data = { entries: [entry('a', 1)], habits: [habit], exports: [exp] };
  const parsed = parseBackup(JSON.stringify(buildBackup(data, 99)));
  assert.deepEqual(parsed.entries, data.entries);
  assert.deepEqual(parsed.habits, data.habits);
  assert.deepEqual(parsed.exports, data.exports);
  assert.equal(parsed.createdAt, 99);
});

test('rejects wrong schemaVersion, bad JSON and malformed entries', () => {
  assert.throws(() => parseBackup('{nope'), /not valid JSON/);
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 3, entries: [] })), /Unsupported backup version 3/);
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 1 })), /missing its entries/);
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 1, entries: [{ id: 'x', type: 'bogus', date: '2026-11-07', data: {}, updatedAt: 1 }] })), /unknown type/);
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 1, entries: [entry('x', 1, { date: 'yesterday' })] })), /bad date/);
});

test('merge: the newer updatedAt wins in both directions', () => {
  const current = { entries: [entry('a', 10, { data: { weight_lb: 181 } })], habits: [], exports: [] };
  const older = { entries: [entry('a', 5, { data: { weight_lb: 170 } })], habits: [], exports: [] };
  assert.equal(mergeBackup(current, older).entries[0].data.weight_lb, 181);
  const newer = { entries: [entry('a', 20, { data: { weight_lb: 175 } })], habits: [], exports: [] };
  assert.equal(mergeBackup(current, newer).entries[0].data.weight_lb, 175);
});

test('merge: a tie keeps the current copy', () => {
  const current = { entries: [entry('a', 10, { data: { weight_lb: 181 } })] };
  const tie = { entries: [entry('a', 10, { data: { weight_lb: 999 } })] };
  assert.equal(mergeBackup(current, tie).entries[0].data.weight_lb, 181);
});

test('merge never deletes: entries, habits and exports missing from the backup stay', () => {
  const current = { entries: [entry('keep', 1)], habits: [habit], exports: [exp] };
  const merged = mergeBackup(current, { entries: [entry('new', 2)], habits: [], exports: [] });
  assert.deepEqual(merged.entries.map((e) => e.id).sort(), ['keep', 'new']);
  assert.equal(merged.habits.length, 1);
  assert.equal(merged.exports.length, 1);
});

test('merge into an empty database restores everything', () => {
  const backup = { entries: [entry('a', 1)], habits: [habit], exports: [exp] };
  const merged = mergeBackup({ entries: [], habits: [], exports: [] }, backup);
  assert.equal(merged.entries.length, 1);
  assert.equal(merged.habits.length, 1);
  assert.equal(merged.exports.length, 1);
});

test('restored exported entries keep exportedAt and exportId', () => {
  const exported = entry('a', 3, { exportedAt: 7, exportId: 'life-log-2026-11-08' });
  const merged = mergeBackup({ entries: [], habits: [], exports: [] }, { entries: [exported], habits: [], exports: [] });
  assert.equal(merged.entries[0].exportedAt, 7);
  assert.equal(merged.entries[0].exportId, 'life-log-2026-11-08');
});

test('merge does not mutate its inputs', () => {
  const current = { entries: [entry('a', 1)], habits: [], exports: [] };
  const backup = { entries: [entry('a', 9)], habits: [], exports: [] };
  const before = JSON.stringify([current, backup]);
  mergeBackup(current, backup);
  assert.equal(JSON.stringify([current, backup]), before);
});

// F66 stage 5: plans and Saved weeks ride along as optional fields; the file is version 2 only when it carries them.
const planA = () => commitPlan(emptyPlan(), '2026-12-14', { 1: [{ session: 'upper_a' }] }, { Guitar: { 1: { minutes: 30 } } });
const weekA = (now = 5) => saveWeek([], 'Busy week', { days: { 1: [{ session: 'upper_a' }] }, areas: {} }, now).list;

test('a backup without plans or weeks stays version 1 and parses with empty plans', () => {
  const b = buildBackup({ entries: [entry('a', 1)], habits: [], exports: [] }, 9);
  assert.equal(b.schemaVersion, 1);
  assert.equal('plans' in b, false);
  const p = parseBackup(JSON.stringify(b));
  assert.deepEqual(p.plans, { versions: [] });
  assert.deepEqual(p.weeks, []);
});

test('plans and weeks round trip as version 2', () => {
  const data = { entries: [], habits: [], exports: [], plans: planA(), weeks: weekA() };
  const b = buildBackup(data, 9);
  assert.equal(b.schemaVersion, 2);
  const p = parseBackup(JSON.stringify(b));
  assert.deepEqual(p.plans, data.plans);
  assert.deepEqual(p.weeks, data.weeks);
});

test('an empty plan or week list does not make a version 2 file', () => {
  assert.equal(buildBackup({ entries: [], plans: emptyPlan(), weeks: [] }, 1).schemaVersion, 1);
});

test('merge: plan versions are united (current wins on the same start date); weeks by id, newer wins', () => {
  const cur = commitPlan(emptyPlan(), '2026-12-14', { 2: [{ session: 'lower' }] });
  const incoming = commitPlan(commitPlan(emptyPlan(), '2026-12-14', { 1: [{ session: 'upper_a' }] }), '2026-12-21', { 3: [{ session: 'upper_b' }] });
  const w1 = weekA(5);
  const w2 = [{ ...w1[0], name: 'Renamed', updatedAt: 9 }];
  const m = mergeBackup({ entries: [], habits: [], exports: [], plans: cur, weeks: w1 }, { entries: [], habits: [], exports: [], plans: incoming, weeks: w2 });
  assert.deepEqual(m.plans.versions.map((v) => v.from), ['2026-12-14', '2026-12-21']);
  assert.deepEqual(m.plans.versions[0].days, { 2: [{ session: 'lower' }] });
  assert.deepEqual(m.weeks.map((w) => w.name), ['Renamed']);
  const older = mergeBackup({ entries: [], weeks: w2 }, { entries: [], weeks: w1 });
  assert.equal(older.weeks[0].name, 'Renamed');
});

test('merge never loses current plans when the backup has none', () => {
  const m = mergeBackup({ entries: [], habits: [], exports: [], plans: planA(), weeks: weekA() }, parseBackup(JSON.stringify(buildBackup({ entries: [] }, 1))));
  assert.equal(m.plans.versions.length, 1);
  assert.equal(m.weeks.length, 1);
});

test('a bad plans or weeks field is dropped, not fatal', () => {
  const p = parseBackup(JSON.stringify({ schemaVersion: 2, entries: [], plans: 'junk', weeks: [null, { id: 1 }] }));
  assert.deepEqual(p.plans, { versions: [] });
  assert.deepEqual(p.weeks, []);
});

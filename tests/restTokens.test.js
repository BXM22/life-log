import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../src/logic/dates.js';
import { addHabit, toggleCheck } from '../src/logic/habits.js';
import { allStreaks } from '../src/logic/streaks.js';
import { computeStats, emptyStats } from '../src/logic/retainedStats.js';
import { buildExport } from '../src/logic/exportBuilder.js';
import { emptyTokens, missedDays, normalizeTokens, tokenLedger, undoToken, useToken } from '../src/logic/restTokens.js';
import { restTokensPanel, restTokensLine } from '../src/ui/restTokensView.js';
import { createRestTokensActions } from '../src/ui/restTokensActions.js';

const A = { id: 'read', name: 'Read' };
const B = { id: 'run', name: 'Run' };
const habits = [A, B];
const MON = '2026-11-02';
const at = (d) => Date.parse(`${d}T18:00:00`);
const tick = (h, d) => toggleCheck([], h, d, at(d));
/** Every habit ticked on n days from `from`, except the ones `miss` names. */
const run = (from, n, miss = () => false, list = habits) => Array.from({ length: n }, (_, i) => addDays(from, i))
  .flatMap((d) => list.filter((h) => !miss(h, d)).map((h) => tick(h, d)));
const bal = (entries, today, stats = null, list = habits) => tokenLedger(entries, list, stats, today).balance;
const put = (entries, e) => [...entries.filter((x) => x.id !== e.id), e];

test('one token for each full Monday to Sunday week, at most 3', () => {
  assert.equal(bal(run(MON, 6), '2026-11-07'), 0);
  assert.equal(bal(run(MON, 7), '2026-11-08'), 1);
  assert.equal(bal(run('2026-11-05', 7), '2026-11-11'), 0); // seven days, but not one calendar week
  assert.equal(bal(run(MON, 14), '2026-11-15'), 2);
  assert.equal(bal(run(MON, 35), '2026-12-06'), 3);
  assert.equal(bal(run(MON, 7, (h, d) => h === B && d === '2026-11-04'), '2026-11-08'), 0);
  assert.equal(bal(run(MON, 7), '2026-11-08', null, []), 0);
});

test('rest days count as done; not-done and deleted checks do not', () => {
  const full = run(MON, 7);
  const change = (f) => full.map((e, i) => (i === 3 ? f(e) : e));
  assert.equal(bal(change((e) => ({ ...e, data: { ...e.data, rest: true } })), '2026-11-08'), 1);
  assert.equal(bal(change((e) => ({ ...e, data: { ...e.data, done: false } })), '2026-11-08'), 0);
  assert.equal(bal(change((e) => ({ ...e, deletedAt: 5 })), '2026-11-08'), 0);
});

test('adding a habit later keeps the tokens you had', () => {
  const entries = run(MON, 14);
  const { habits: three, habit } = addHabit(habits, 'Stretch', '2026-11-16');
  assert.equal(habit.since, '2026-11-16');
  assert.equal(bal(entries, '2026-11-16', null, three), 2);
  assert.equal(bal([...entries, ...run('2026-11-16', 7)], '2026-11-22', null, three), 2); // Stretch was needed that week
  assert.deepEqual(addHabit([], 'Read').habit, { id: 'read', name: 'Read' });
});

// Two full weeks, then Run missed on Tuesday the 17th; today is Thursday the 19th.
const today = '2026-11-19';
const base = () => run(MON, 17, (h, d) => h === B && d === '2026-11-17');

test('using a token fills the day as a paid rest day and joins the streak', () => {
  const entries = base();
  const [m] = missedDays(entries, habits, null, today);
  assert.deepEqual([m.habit.id, m.date, m.before, m.after], ['run', '2026-11-17', 1, 17]);
  const { entry } = useToken(entries, habits, null, B, '2026-11-17', today, at(today));
  assert.deepEqual(entry.data, { habit: 'Run', done: true, rest: true, token: true });
  assert.equal(entry.id, 'hc-run-2026-11-17');
  const next = put(entries, entry);
  assert.equal(allStreaks(next, habits, today).find((s) => s.id === 'run').current, 17);
  assert.equal(bal(next, today), 1);
  assert.equal(missedDays(next, habits, null, today).length, 0);
  assert.match(buildExport([entry], { now: at(today), existingFilenames: [] }).markdown, /- \[x\] Run \(rest day\)/);
});

test('a week finished with a token earns nothing', () => {
  const entries = [...base(), ...run('2026-11-19', 4)];
  const { entry } = useToken(entries, habits, null, B, '2026-11-17', '2026-11-22', at('2026-11-22'));
  assert.equal(bal(put(entries, entry), '2026-11-22'), 1);
});

test('a token cannot be used today, too far back, on a done or wiped day, or without a balance', () => {
  const e = base();
  const no = (date, stats = null, list = e) => useToken(list, habits, stats, B, date, today, 1).error;
  assert.match(no(today), /last 7 days/);
  assert.match(no('2026-11-11'), /last 7 days/);
  assert.match(no('garbage'), /last 7 days/);
  assert.match(no('2026-11-18'), /already done/);
  assert.match(no('2026-11-17', { wipedThrough: '2026-11-17' }), /wiped/);
  assert.match(no('2026-11-17', null, e.filter((x) => x.date > '2026-11-09')), /no rest tokens/);
  assert.equal(missedDays(e, habits, { wipedThrough: '2026-11-17' }, today).length, 0);
  assert.equal(missedDays([], habits, null, today).length, 0); // nothing before it, so no streak to hold
});

test('taking a token back: unexported is deleted, exported flips to not done, both return the token', () => {
  const entries = base();
  const { entry } = useToken(entries, habits, null, B, '2026-11-17', today, 100);
  const gone = undoToken(put(entries, entry), B, '2026-11-17', 200).entry;
  assert.equal(gone.deletedAt, 200);
  assert.equal(bal(put(entries, gone), today), 2);
  const sent = { ...entry, exportedAt: 150, exportId: 'x' };
  const off = undoToken(put(entries, sent), B, '2026-11-17', 200).entry;
  assert.deepEqual([off.data.done, off.deletedAt, off.updatedAt], [false, null, 200]);
  assert.equal(bal(put(entries, off), today), 2);
  assert.match(undoToken(entries, B, '2026-11-18', 1).error, /no rest token/); // a real check is never undone here
});

test('a deleted or exported not-done check for the day is reused', () => {
  const old = tick(B, '2026-11-17');
  for (const was of [{ ...old, deletedAt: 9 }, { ...old, data: { ...old.data, done: false }, exportedAt: 5, exportId: 'x' }]) {
    const { entry } = useToken([...base(), was], habits, null, B, '2026-11-17', today, 1000);
    assert.deepEqual([entry.id, entry.deletedAt, entry.updatedAt, entry.exportedAt, entry.data.token], [was.id, null, 1000, was.exportedAt, true]);
  }
});

const wipe = (entries, stats, day, through) => {
  const next = { ...computeStats(entries, stats ?? emptyStats(), 1, { habits, today: day }), wipedThrough: through };
  return { entries: entries.filter((e) => e.date > through), stats: next };
};

test('the balance survives wipes and nothing is counted twice', () => {
  const start = base();
  const { entry } = useToken(start, habits, null, B, '2026-11-17', today, at(today));
  const all = put(start, entry);
  const before = tokenLedger(all, habits, null, today);
  for (const through of ['2026-11-04', '2026-11-10', '2026-11-12', '2026-11-17', today]) {
    const w = wipe(all, null, today, through);
    assert.deepEqual(tokenLedger(w.entries, habits, w.stats, today), before, through);
    const again = wipe(w.entries, w.stats, today, through);
    assert.deepEqual(tokenLedger(again.entries, habits, again.stats, today), before, `${through} twice`);
    assert.deepEqual(tokenLedger(all, habits, w.stats, today), before, `${through} restored`); // a backup brings the entries back
  }
});

test('a week wiped part way through still counts once it is finished', () => {
  const w = wipe(run(MON, 4), null, '2026-11-05', '2026-11-04');
  const later = [...w.entries, ...run('2026-11-06', 3)];
  assert.equal(bal(later, '2026-11-08', w.stats), 1);
  assert.equal(bal(later.slice(0, -1), '2026-11-08', w.stats), 0);
});

test('a kept week stays when the habit list changes, and computeStats works without the new argument', () => {
  const all = run(MON, 14);
  const w = wipe(all, null, '2026-11-16', '2026-11-15');
  assert.equal(bal([], '2026-11-16', w.stats, [...habits, { id: 'new', name: 'New' }]), 2);
  const plain = computeStats(all, emptyStats(), 1);
  assert.equal(bal([], '2026-11-16', plain), 2); // judged later from the kept days
});

test('old and damaged stats records are safe', () => {
  const old = emptyStats();
  delete old.tokens;
  assert.equal(bal(run(MON, 7), '2026-11-08', old), 1);
  assert.deepEqual(computeStats([], old, 1).tokens, emptyTokens());
  assert.deepEqual(normalizeTokens({ weeks: 'x', spends: [null, { date: 1 }], days: { junk: [1], '2026-11-02': [1, 'Read'] } }), { weeks: [], spends: [], days: { '2026-11-02': ['Read'] } });
});

test('spending at the cap makes room for the next one', () => {
  const entries = run(MON, 28, (h, d) => h === B && d === '2026-11-27'); // three full weeks, then a miss
  const day = '2026-11-29';
  assert.equal(bal(entries, day), 3);
  const next = put(entries, useToken(entries, habits, null, B, '2026-11-27', day, at(day)).entry);
  assert.equal(bal(next, day), 2);
  assert.equal(bal([...next, ...run('2026-11-30', 7)], '2026-12-06'), 3);
});

test('the panel shows balance, how to earn, the action and escaped names', () => {
  const X = { id: '<i>x</i>', name: '<i>X</i>' };
  const list = [A, X];
  const entries = run(MON, 17, (h, d) => h === X && d === '2026-11-17', list);
  const html = restTokensPanel({ habits: list, entries }, today);
  assert.match(html, /2 of 3/);
  assert.match(html, /to earn one/);
  assert.match(html, /data-action="tokenUse" data-habit="&lt;i&gt;x&lt;\/i&gt;" data-date="2026-11-17"/);
  assert.match(html, /Streak goes from 1 to 17 days/);
  assert.ok(!html.includes('<i>X'));
  assert.ok(!restTokensPanel({ habits, entries: base().filter((e) => e.date > '2026-11-09') }, today).includes('tokenUse')); // no balance
  assert.equal(restTokensPanel({ habits: [] }, today), '');
  assert.match(restTokensLine({ habits, entries: [], dayStartHour: 4 }), /You have 0 rest tokens/);
});

test('actions save one entry, offer undo, and leave state alone when saving fails', async () => {
  const saved = [];
  const state = { habits, entries: base(), stats: null };
  const deps = { state, saveFail: () => 'failed', today: () => today };
  const a = createRestTokensActions({ ...deps, saveEntries: async (e) => { saved.push(...e); } });
  const el = { dataset: { habit: 'run', date: '2026-11-17' } };
  await a.tokenUse(el);
  assert.equal(saved.length, 1);
  assert.equal(state.undo.action, 'tokenUndo');
  assert.equal(state.undo.msg, state.msg);
  assert.match(restTokensPanel(state, today), /data-action="tokenUndo" data-habit="run" data-date="2026-11-17"/);
  await a.tokenUndo({ dataset: { action: 'tokenUndo' } }); // from the toast
  assert.equal(bal(state.entries, today), 2);
  const n = state.entries.length;
  const bad = createRestTokensActions({ ...deps, saveEntries: async () => { throw new Error('full'); } });
  await bad.tokenUse(el);
  assert.equal(state.msg, 'failed');
  assert.equal(state.entries.length, n);
  assert.equal(bal(state.entries, today), 2);
});

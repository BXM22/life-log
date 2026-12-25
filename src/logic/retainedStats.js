// Facts that cannot be rebuilt once old entries are wiped. Pure: no storage, no clock.
//
// Stats shape (one record in the retained_stats store, key 'stats'):
//   { key: 'stats', updatedAt,
//     best:    { [name]: longest streak in days ever seen },
//     anchors: { [name]: { date, streak } }   // streak ending on the latest done date
//     lastSets:{ [focus]: { date, minutes, best_bpm } },
//     weighIns:[ { date, weight_lb } ]        // last 7 days with a weigh-in
//     records: top 5 per personal-record list (see records.js)
//     tokens:  rest tokens earned and spent, plus recent done days (see restTokens.js; missing in older records) }
// "name" is a habit name, or GUITAR for guitar practice days.

import { addDays } from './dates.js';
import { guitarView } from './sessions.js';
import { currentStreak } from './habits.js';
import { emptyRecords, mergeRecords } from './records.js';
import { emptyTokens, retainTokens } from './restTokens.js';

export const GUITAR = '__guitar__';
const MAX_WEIGH_INS = 7;

// wipedThrough: the newest date a Wipe has removed entries for (F66). A planned day on or before it with nothing logged
// reads "Not on this phone", never "Not logged". Set by the wipe action; computeStats only carries it forward.
export const emptyStats = () => ({ key: 'stats', updatedAt: 0, best: {}, anchors: {}, lastSets: {}, lastLifts: {}, weighIns: [], records: emptyRecords(), wipedThrough: null, tokens: emptyTokens() });

const alive = (e) => !e.deletedAt;

/** Done dates per streak name, as { name: Set(dates) }. Guitar days count as one name. */
function doneDates(entries) {
  const out = new Map();
  const add = (name, date) => { if (!out.has(name)) out.set(name, new Set()); out.get(name).add(date); };
  for (const e of entries) {
    if (!alive(e)) continue;
    if (e.type === 'habit_check' && e.data?.done) add(e.data.habit, e.date);
    else if (guitarView(e)) add(GUITAR, e.date);
  }
  return out;
}

/** Longest run of consecutive days in a Set of YYYY-MM-DD dates. */
export function longestRun(dates) {
  const sorted = [...dates].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

/** Streak ending on `end` (counted back while every day is done), using the habit helper. */
function streakEndingAt(dates, name, end) {
  const entries = [...dates].map((date) => ({ type: 'habit_check', date, deletedAt: null, data: { habit: name, done: true } }));
  return currentStreak(entries, { name }, end);
}

/**
 * New stats from every current entry plus the previous stats. Never loses information:
 * best streaks only grow, anchors and last sets only move forward in time.
 * habits and today (the logical date) let finished weeks be judged for rest tokens before their entries go.
 */
export function computeStats(entries, prev = emptyStats(), now = 0, { habits = null, today = null } = {}) {
  const base = { ...emptyStats(), ...prev };
  const best = { ...base.best };
  const anchors = { ...base.anchors };

  for (const [name, dates] of doneDates(entries)) {
    const latest = [...dates].sort().pop();
    best[name] = Math.max(best[name] || 0, longestRun(dates));
    if (!anchors[name] || latest >= anchors[name].date) {
      anchors[name] = { date: latest, streak: streakEndingAt(dates, name, latest) };
    }
  }

  const lastSets = { ...base.lastSets };
  for (const e of entries) {
    const g = alive(e) ? guitarView(e) : null;
    if (!g) continue;
    const focus = g.focus || 'practice';
    const cur = lastSets[focus];
    if (!cur || e.date >= cur.date) {
      lastSets[focus] = { date: e.date, minutes: g.minutes, best_bpm: g.best_bpm ?? null };
    }
  }

  // Last working set per lift, so pre-fill and "what to beat" survive a wipe.
  const lastLifts = { ...base.lastLifts };
  for (const e of entries) {
    if (!alive(e) || e.type !== 'lift_set' || e.data.kind !== 'working') continue;
    const cur = lastLifts[e.data.exercise];
    if (!cur || e.date > cur.date || (e.date === cur.date && e.updatedAt >= cur.at)) {
      const { weight, reps, seconds, side, load } = e.data;
      lastLifts[e.data.exercise] = { date: e.date, at: e.updatedAt, weight, reps, seconds, side, load: load ?? null };
    }
  }

  // Latest weigh-in per day wins; keep the most recent MAX_WEIGH_INS days.
  const perDay = new Map(base.weighIns.map((w) => [w.date, { ...w, at: 0 }]));
  for (const e of entries) {
    if (!alive(e) || e.type !== 'weigh_in') continue;
    const cur = perDay.get(e.date);
    if (!cur || e.updatedAt >= cur.at) perDay.set(e.date, { date: e.date, weight_lb: e.data.weight_lb, at: e.updatedAt });
  }
  const weighIns = [...perDay.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_WEIGH_INS)
    .map(({ date, weight_lb }) => ({ date, weight_lb }));

  const records = mergeRecords(base.records, entries);

  const tokens = retainTokens(base.tokens, entries, { habits, today });

  return { key: 'stats', updatedAt: now, best, anchors, lastSets, lastLifts, weighIns, records, wipedThrough: base.wipedThrough ?? null, tokens };
}

/**
 * Current streak for display. Takes the larger of: the streak counted from remaining entries,
 * the same streak extended by an anchor that ends the day before it, and the anchor itself
 * while it is still alive (ended today or yesterday).
 */
export function streakWithStats(entries, name, today, stats) {
  const habit = { name };
  const list = name === GUITAR
    ? entries.filter((e) => guitarView(e)).map((e) => ({ type: 'habit_check', date: e.date, deletedAt: e.deletedAt, data: { habit: name, done: true } }))
    : entries;
  const n = currentStreak(list, habit, today);
  const anchor = stats?.anchors?.[name];
  if (!anchor) return n;

  const alivedAnchor = anchor.date >= addDays(today, -1) ? anchor.streak : 0;
  let extended = 0;
  if (n > 0) {
    const doneToday = list.some((e) => !e.deletedAt && e.data?.done && e.data.habit === name && e.date === today);
    const earliest = addDays(today, doneToday ? -(n - 1) : -n);
    if (anchor.date === addDays(earliest, -1)) extended = n + anchor.streak;
  }
  return Math.max(n, extended, alivedAnchor);
}

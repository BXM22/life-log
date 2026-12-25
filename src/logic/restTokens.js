// Rest tokens (F44). Pure: no storage, no clock; callers pass the logical `today`.
//   tokenLedger(entries, habits, stats, today) -> { balance, weeks: [Monday], spends: [{ date, habit, on }] }
//   missedDays(entries, habits, stats, today)  -> [{ habit, date, before, after }] days a token could cover
//   useToken | undoToken                       -> { entry } to save, or { error }
//   retainTokens(prev, entries, { habits, today }) -> the part of the stats record that outlives a Wipe
//
// Earn: one token for each Monday to Sunday week in which every habit on the list was done every day. Rest days count as done.
//   A habit with a `since` date (set when it is added) is only asked for from that day, so a new habit never takes back old tokens.
//   A week that holds a day covered by a token earns nothing.
// Hold: 3 at most. A token earned while holding 3 is lost, so earning and spending are replayed in date order.
// Spend: a normal habit_check entry { done: true, rest: true, token: true }. Unticking or deleting it gives the token back.
//
// Wipe: stats.tokens = { weeks: [Monday], spends: [{ date, habit, on }], days: { date: [habit names done] } }.
//   weeks and spends are keyed by date, so an entry that is still here (or comes back from a backup) is never counted twice.
//   days holds the done habits of recent days, so a week that is only partly wiped can still be completed.

import { addDays, logicalDate } from './dates.js';
import { weekDates } from './weekView.js';
import { findCheck, habitId, isChecked, toggleCheck } from './habits.js';
import { habitDays, streakOf } from './streaks.js';

export const MAX_TOKENS = 3;
export const TOKEN_WINDOW = 7; // days back a token can reach
const KEEP_DAYS = 21; // how long `days` outlives its entries once its week has been judged

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v) => typeof v === 'string' && DATE_RE.test(v);
const keyOf = (name, date) => `${habitId(name) ?? ''}|${date}`;

export const emptyTokens = () => ({ weeks: [], spends: [], days: {} });

/** Any stored value in (older stats records have none), a valid record out. */
export function normalizeTokens(raw) {
  const out = emptyTokens();
  if (!raw || typeof raw !== 'object') return out;
  out.weeks = [...new Set((Array.isArray(raw.weeks) ? raw.weeks : []).filter(isDate))].sort();
  out.spends = (Array.isArray(raw.spends) ? raw.spends : []).filter((s) => s && isDate(s.date) && isDate(s.on) && typeof s.habit === 'string')
    .map(({ date, habit, on }) => ({ date, habit, on }));
  if (raw.days && typeof raw.days === 'object') {
    for (const [d, names] of Object.entries(raw.days)) if (isDate(d) && Array.isArray(names)) out.days[d] = names.filter((n) => typeof n === 'string');
  }
  return out;
}

/** The one check per habit and day, as Map(key -> entry). The stable id wins over an older entry with the same name and date. */
function checksOf(entries) {
  const out = new Map();
  for (const e of entries) {
    if (e.type !== 'habit_check' || typeof e.data?.habit !== 'string') continue;
    const k = keyOf(e.data.habit, e.date);
    if (!out.has(k) || e.id === `hc-${habitId(e.data.habit)}-${e.date}`) out.set(k, e);
  }
  return out;
}

const isDone = (e) => !e.deletedAt && Boolean(e.data.done);

/** Kept spends plus the live ones. An entry on this phone always decides for its own day. */
function allSpends(checks, kept) {
  const out = new Map();
  for (const s of kept.spends) if (!checks.has(keyOf(s.habit, s.date))) out.set(keyOf(s.habit, s.date), s);
  for (const [k, e] of checks) if (isDone(e) && e.data.token) out.set(k, { date: e.date, habit: e.data.habit, on: logicalDate(e.updatedAt) });
  return out;
}

const required = (habit, date) => !isDate(habit.since) || date >= habit.since;

export function tokenLedger(entries, habits, stats, today) {
  const kept = normalizeTokens(stats?.tokens);
  const checks = checksOf(entries);
  const spends = allSpends(checks, kept);
  const list = habits ?? [];
  const done = (name, date) => {
    const e = checks.get(keyOf(name, date));
    return e ? isDone(e) : Boolean(kept.days[date]?.some((n) => habitId(n) === habitId(name)));
  };

  const mondays = new Set(kept.weeks);
  for (const e of checks.values()) if (e.date <= today) mondays.add(weekDates(e.date)[0]);
  for (const d of Object.keys(kept.days)) if (d <= today) mondays.add(weekDates(d)[0]);

  const spentIn = new Set([...spends.values()].map((s) => weekDates(s.date)[0]));
  const earned = (monday) => {
    const days = weekDates(monday);
    if (days[6] > today || spentIn.has(monday)) return false;
    // Judged before a Wipe: it stands, unless a check still on this phone now says otherwise.
    if (kept.weeks.includes(monday)) return !list.some((h) => days.some((d) => required(h, d) && checks.has(keyOf(h.name, d)) && !done(h.name, d)));
    return days.every((d) => { const need = list.filter((h) => required(h, d)); return need.length > 0 && need.every((h) => done(h.name, d)); });
  };
  const weeks = [...mondays].filter(earned).sort();

  // Replay in date order. A week is earned on its Sunday, before anything spent that day.
  const events = [...weeks.map((w) => ({ on: addDays(w, 6), n: 1 })), ...[...spends.values()].map((s) => ({ on: s.on, n: -1 }))]
    .sort((a, b) => a.on.localeCompare(b.on) || b.n - a.n);
  const balance = events.reduce((b, ev) => Math.min(MAX_TOKENS, Math.max(0, b + ev.n)), 0);
  return { balance, weeks, spends: [...spends.values()].sort((a, b) => b.date.localeCompare(a.date) || a.habit.localeCompare(b.habit)) };
}

/** Why a token cannot cover this day, or null when it can (the balance is checked separately). */
function blocked(entries, habit, stats, today, date) {
  if (!isDate(date) || date >= today || date < addDays(today, -TOKEN_WINDOW)) return `A rest token works on the last ${TOKEN_WINDOW} days, not today.`;
  if (isChecked(entries, habit, date)) return 'That day is already done.';
  if (!required(habit, date)) return `${habit.name} was not on your list that day.`;
  // A wiped day may well have been done; its entry is just not on this phone.
  if (stats?.wipedThrough && date <= stats.wipedThrough) return 'That day has been wiped from this phone.';
  return null;
}

/**
 * Days in the last week a token could cover, newest first, only for habits you had already started by then.
 * before and after are the habit's current streak without and with the token.
 */
export function missedDays(entries, habits, stats, today) {
  const out = [];
  for (const habit of habits ?? []) {
    const days = habitDays(entries, habit);
    const anchor = stats?.anchors?.[habit.name];
    const started = [...days, ...(anchor ? [anchor.date] : [])].sort()[0];
    if (!started) continue;
    const before = streakOf(days, today).current;
    for (let i = 1; i <= TOKEN_WINDOW; i += 1) {
      const date = addDays(today, -i);
      if (date < started || blocked(entries, habit, stats, today, date)) continue;
      out.push({ habit, date, before, after: streakOf(new Set([...days, date]), today).current });
    }
  }
  return out;
}

/** Cover one missed day. Returns { entry } to save or { error }. An exported or deleted check is reused, as toggleCheck does. */
export function useToken(entries, habits, stats, habit, date, today, now) {
  const why = blocked(entries, habit, stats, today, date);
  if (why) return { error: why };
  if (tokenLedger(entries, habits, stats, today).balance < 1) return { error: 'You have no rest tokens right now.' };
  const e = toggleCheck(entries, habit, date, now);
  return { entry: { ...e, data: { ...e.data, rest: true, token: true } } };
}

/** Take a token back: the day is missed again. Returns { entry } or { error }. An exported day flips to not done and exports again. */
export function undoToken(entries, habit, date, now) {
  const e = findCheck(entries, habit, date);
  if (!e || !isDone(e) || !e.data.token) return { error: 'There is no rest token on that day.' };
  return { entry: toggleCheck(entries, habit, date, now) };
}

/**
 * What to keep in the stats record before entries are wiped. Without `habits` and `today` no week can be judged yet,
 * so the days are all kept and judged later.
 */
export function retainTokens(prev, entries, { habits = null, today = null } = {}) {
  const kept = normalizeTokens(prev);
  const checks = checksOf(entries);
  const days = { ...kept.days };
  for (const e of checks.values()) {
    const others = (days[e.date] ?? []).filter((n) => habitId(n) !== habitId(e.data.habit));
    const names = isDone(e) ? [...others, e.data.habit] : others;
    if (names.length) days[e.date] = names; else delete days[e.date];
  }
  const spends = [...allSpends(checks, kept).values()].sort((a, b) => a.date.localeCompare(b.date) || a.habit.localeCompare(b.habit));
  if (!habits || !today) return { weeks: kept.weeks, spends, days };
  const { weeks } = tokenLedger(entries, habits, { tokens: kept }, today);
  const from = weekDates(addDays(today, -KEEP_DAYS))[0];
  return { weeks, spends, days: Object.fromEntries(Object.entries(days).filter(([d]) => d >= from)) };
}

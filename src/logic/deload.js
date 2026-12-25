// Lighter week suggestion (F45). Pure: storage and `today` (a logical date) are passed in. Entries, template and records are never changed.
//   deloadSuggestion(entries, today, st) -> { weeks, up, total, lift, from, to } or null
//   prefillFor(entries, stats, exercise, st, today) -> { last, base, weight, mode } for the Exercise page
//   loadDeload | saveDeload (localStorage `lifelog.deload`), startDeload | dismissDeload | endDeload, isActive, isHidden, daysLeft
// State: { start, end, dismissedOn }, each a YYYY-MM-DD date or null. One lighter week is remembered at a time.
//
// The rule, on purpose hard to meet. All of these must be true for the last 6 full Monday to Sunday weeks (this week is ignored):
//   1. Weighted working sets on at least 2 days in every one of the 6 weeks.
//   2. A main lift is a weighted lift logged in at least 4 of the 6 weeks. There are at least 2 of them.
//   3. A main lift is going up when the average of its last 2 logged weeks (best est. 1RM per week) is at least 1% above the
//      average of its first 2, and its latest week is above its first. More than half of the main lifts, and at least 2, go up.
//   4. No week already looks light: none has less than 60% of the middle week's volume (weight x reps).
//   5. The last lighter week taken here ended before the 6 weeks began, and "Not now" was not tapped in the last 14 days.
// Wiped entries count as weeks without training, so with too little data left on the phone nothing is suggested.

import { addDays } from './dates.js';
import { weekDates } from './weekView.js';
import { oneRmSeries, setScore } from './progress.js';
import { lastWorking } from './workout.js';

export const DELOAD_KEY = 'lifelog.deload';
export const DELOAD_WEEKS = 6;
export const DELOAD_DAYS = 7;
export const DISMISS_DAYS = 14;
export const PLATE_STEP = 2.5; // the step the weight buttons and the warm-up suggestion use
const SHARE = 0.9;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const date = (v) => (typeof v === 'string' && DATE_RE.test(v) && addDays(v, 0) === v ? v : null);

export const emptyDeload = () => ({ start: null, end: null, dismissedOn: null });

/** Any stored value in, a valid state out. */
export function normalizeDeload(raw) {
  const out = emptyDeload();
  if (!raw || typeof raw !== 'object') return out;
  const start = date(raw.start);
  const end = date(raw.end);
  if (start && end && end >= start && end <= addDays(start, DELOAD_DAYS - 1)) { out.start = start; out.end = end; }
  out.dismissedOn = date(raw.dismissedOn);
  return out;
}

export function loadDeload(storage) {
  try { return normalizeDeload(JSON.parse(storage.getItem(DELOAD_KEY))); } catch { return emptyDeload(); }
}

/** Returns true if saved, false if storage refused. */
export function saveDeload(storage, st) {
  try { storage.setItem(DELOAD_KEY, JSON.stringify(normalizeDeload(st))); return true; } catch { return false; }
}

export const startDeload = (today) => ({ start: today, end: addDays(today, DELOAD_DAYS - 1), dismissedOn: null });
export const dismissDeload = (st, today) => ({ ...normalizeDeload(st), dismissedOn: today });

/** End early: today is a normal day again. Ending on the first day means no lighter week happened, so it counts as "Not now". */
export function endDeload(st, today) {
  const s = normalizeDeload(st);
  if (!s.start || today <= s.start) return { start: null, end: null, dismissedOn: today };
  return { ...s, end: addDays(today, -1) };
}

export const isActive = (st, today) => Boolean(st?.start && st.end && today >= st.start && today <= st.end);
export const isHidden = (st, today) => Boolean(st?.dismissedOn && today >= st.dismissedOn && today < addDays(st.dismissedOn, DISMISS_DAYS));

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** Why a lighter week is worth offering, from the logged sets, or null. See the rule at the top. */
export function deloadSuggestion(entries, today, st = null) {
  if (isActive(st, today) || isHidden(st, today)) return null;
  const weeks = Array.from({ length: DELOAD_WEEKS }, (_, i) => weekDates(today, i - DELOAD_WEEKS));
  const first = weeks[0][0];
  const last = weeks[DELOAD_WEEKS - 1][6];
  if (st?.end && st.end >= first) return null;

  const sets = entries.filter((e) => e.type === 'lift_set' && !e.deletedAt && e.data?.kind === 'working'
    && e.date >= first && e.date <= last && setScore(e.data)?.unit === '1RM' && e.data.weight > 0);
  const byWeek = weeks.map((w) => sets.filter((e) => e.date >= w[0] && e.date <= w[6]));
  if (byWeek.some((list) => new Set(list.map((e) => e.date)).size < 2)) return null;
  const volume = byWeek.map((list) => list.reduce((n, e) => n + e.data.weight * e.data.reps, 0));
  const sorted = [...volume].sort((a, b) => a - b);
  const middle = (sorted[DELOAD_WEEKS / 2 - 1] + sorted[DELOAD_WEEKS / 2]) / 2;
  if (volume.some((v) => v < middle * 0.6)) return null;

  const main = [...new Set(sets.map((e) => e.data.exercise))].map((name) => {
    const best = oneRmSeries(sets, name, today, DELOAD_WEEKS + 1).slice(0, DELOAD_WEEKS).map((w) => w.best).filter((v) => v != null);
    if (best.length < 4) return null;
    const gain = mean(best.slice(-2)) / mean(best.slice(0, 2));
    return { name, from: best[0], to: best[best.length - 1], gain, up: gain >= 1.01 && best[best.length - 1] > best[0] };
  }).filter(Boolean);
  const up = main.filter((m) => m.up).sort((a, b) => b.gain - a.gain || a.name.localeCompare(b.name));
  if (up.length < 2 || up.length * 2 <= main.length) return null;
  return { weeks: DELOAD_WEEKS, up: up.length, total: main.length, lift: up[0].name, from: up[0].from, to: up[0].to };
}

/** About 90% of a weight, rounded to the 2.5 lb step and never above the weight itself. */
export function lighterWeight(weight) {
  const w = Number(weight);
  if (!(w > 0)) return weight;
  return Math.min(w, Math.max(PLATE_STEP, Math.round((w * SHARE) / PLATE_STEP) * PLATE_STEP));
}

/**
 * What to fill in for an exercise.
 *   last    the real last working set (as lastWorking gives it)
 *   base    the set to work from: the last one before the lighter week, during it and until you train the lift again after it
 *   weight  the weight to fill in (null when there is none)
 *   mode    null | 'light' (the lighter week is on) | 'after' (it is over and the last set was from that week)
 * Working from the set before the week means the 10% never stacks up, and the usual weight comes back afterwards.
 */
export function prefillFor(entries, stats, exercise, st, today) {
  const last = lastWorking(entries, stats, exercise);
  const plain = { last, base: last, weight: last?.weight ?? null, mode: null };
  if (!last || !st?.start || !st.end || today < st.start) return plain;
  const on = isActive(st, today);
  if (!on && (last.date > st.end || last.date < st.start)) return plain; // over, and the last set is not from that week
  let base = last;
  if (last.date >= st.start) {
    const kept = stats?.lastLifts?.[exercise];
    base = lastWorking(entries.filter((e) => e.date < st.start), kept && kept.date < st.start ? stats : null, exercise);
    if (!base) return plain; // nothing older to work from: use the set as it was logged
  }
  // Less help on an assisted lift makes it harder, so assisted weights are left alone.
  const lowers = on && base.weight > 0 && base.load !== 'assisted';
  if (on) return { last, base, weight: lowers ? lighterWeight(base.weight) : base.weight ?? null, mode: lowers ? 'light' : null };
  return { last, base, weight: base.weight ?? null, mode: 'after' };
}

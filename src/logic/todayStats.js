// Today screen numbers: habit share, 7-day habit dots, body and guitar stats, sync summary.
// Pure: callers pass the logical `day` and `now`. Nothing here throws, touches storage or the DOM.
import { addDays } from './dates.js';
import { isChecked } from './habits.js';
import { liveEntries, weightHistory } from './entries.js';
import { guitarView } from './sessions.js';
import { isDirty } from './exportBuilder.js';
import { GOAL_WEIGHT } from './weekView.js';

const MIN_MS = 60000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;
const list = (v) => (Array.isArray(v) ? v.filter((e) => e && typeof e === 'object') : []);
const round1 = (n) => Math.round(n * 10) / 10;

/** { done, total, pct } of habits checked on `day`. pct is a whole number 0..100. */
export function habitShare(entries, habits, day) {
  const es = list(entries);
  const hs = list(habits);
  const done = hs.filter((h) => isChecked(es, h, day)).length;
  const total = hs.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * The last n days for one habit, oldest first, ending on `day`: [{ date, status }].
 * 'done' when checked (rest days count), 'missed' when not done but something was logged that day,
 * 'none' when nothing was logged at all. Today is still open, so not done yet is 'none'.
 */
export function habitDots(entries, habit, day, n = 7) {
  const es = list(entries);
  const logged = new Set(liveEntries(es).map((e) => e.date));
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const out = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = addDays(day, -i);
    let status = 'none';
    if (habit && isChecked(es, habit, date)) status = 'done';
    else if (date !== day && logged.has(date)) status = 'missed';
    out.push({ date, status });
  }
  return out;
}

/**
 * Body and guitar numbers for the Today grid, from live entries (plus retained stats, so wiped
 * weigh-ins and records still count).
 * - latest: newest weigh-in on or before `day`; lowest: lowest weigh-in ever (entries, retained
 *   weigh-ins and the bodyweight record list).
 * - guitarWeekMin: guitar minutes over the 7 days ending `day` (legacy guitar entries and
 *   Guitar-area sessions). Retained stats keep no per-day minutes, so wiped days do not count.
 * - bestBpm30: best BPM over the 30 days ending `day`, including retained last sets dated in range.
 */
export function bodyStats(entries, day, stats) {
  const live = liveEntries(list(entries));
  let history = [];
  try { history = weightHistory(live, stats); } catch { history = []; }
  history = history.filter((w) => Number.isFinite(Number(w.weight_lb)) && w.date <= day);
  const latest = history.length ? { lb: Number(history[0].weight_lb), date: history[0].date } : null;

  const lows = history.map((w) => ({ lb: Number(w.weight_lb), date: w.date }));
  for (const r of list(stats?.records?.bodyweight)) {
    if (Number.isFinite(Number(r.value)) && typeof r.date === 'string') lows.push({ lb: Number(r.value), date: r.date });
  }
  const lowest = lows.reduce((best, w) => (!best || w.lb < best.lb || (w.lb === best.lb && w.date < best.date) ? w : best), null);

  const weekStart = addDays(day, -6);
  const monthStart = addDays(day, -29);
  let guitarWeekMin = 0;
  let bestBpm30 = null;
  const bump = (bpm) => {
    const v = Number(bpm);
    if (bpm != null && Number.isFinite(v) && v > 0 && (bestBpm30 == null || v > bestBpm30)) bestBpm30 = v;
  };
  for (const e of live) {
    const g = guitarView(e);
    if (!g || e.date > day) continue;
    if (e.date >= weekStart) guitarWeekMin += Number(g.minutes) || 0;
    if (e.date >= monthStart) bump(g.best_bpm);
  }
  for (const s of Object.values(stats?.lastSets || {})) {
    if (s && typeof s.date === 'string' && s.date >= monthStart && s.date <= day) bump(s.best_bpm);
  }

  return {
    latest,
    goal: GOAL_WEIGHT,
    toGoal: latest ? round1(latest.lb - GOAL_WEIGHT) : null,
    lowest,
    guitarWeekMin,
    bestBpm30,
  };
}

/**
 * { agoText, unexportedDays }. "Waiting" follows syncStatus.waitingCount: live, non-note, dirty
 * (never exported or edited since export). unexportedDays counts distinct dates among those.
 */
export function syncStats({ entries, lastExportAt, now } = {}) {
  const waiting = list(entries).filter((e) => e.type !== 'note' && isDirty(e));
  const unexportedDays = new Set(waiting.map((e) => e.date)).size;
  const at = Number(lastExportAt);
  const t = Number(now);
  let agoText = 'Never exported';
  if (lastExportAt != null && Number.isFinite(at) && Number.isFinite(t)) {
    const d = Math.max(0, t - at);
    if (d < MIN_MS) agoText = 'Last export just now';
    else if (d < HOUR_MS) agoText = `Last export ${Math.floor(d / MIN_MS)} min ago`;
    else if (d < DAY_MS) agoText = `Last export ${Math.floor(d / HOUR_MS)} h ago`;
    else agoText = `Last export ${Math.floor(d / DAY_MS)} d ago`;
  }
  return { agoText, unexportedDays };
}

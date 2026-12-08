// Quick workout run (F75): when a quick workout started and finished, plus the finish summary.
// Pure apart from the storage helpers, which take the storage object and never throw.
// Run: { day, startAt, finishedAt, session } (ms; session is the quick id, so a reopened app returns to the live page). View state only: it is never an entry and never exported.
// The export's duration comes from the logged sets instead (see quickMinutes in workout.js).

import { liveEntries } from './entries.js';
import { setText } from './workout.js';
import { isQuickId } from './template.js';
import { isDirty } from './exportBuilder.js';

export const RUN_KEY = 'lifelog.quickRun';

const isRun = (r) => r && typeof r === 'object' && typeof r.day === 'string' && Number.isFinite(r.startAt)
  && (r.finishedAt == null || Number.isFinite(r.finishedAt));

/** Today's run, or null (a run from another day is ignored). */
export function loadRun(storage, day) {
  try {
    const r = JSON.parse(storage.getItem(RUN_KEY));
    if (!isRun(r) || r.day !== day) return null;
    return { day: r.day, startAt: r.startAt, finishedAt: r.finishedAt ?? null, session: isQuickId(r.session) ? r.session : '__quick' };
  } catch { return null; }
}

export function saveRun(storage, run) {
  try {
    if (run) storage.setItem(RUN_KEY, JSON.stringify(run)); else storage.removeItem(RUN_KEY);
    return true;
  } catch { return false; }
}

export const startRun = (day, now, session = '__quick') => ({ day, startAt: now, finishedAt: null, session });
export const finishRun = (run, now) => (run ? { ...run, finishedAt: run.finishedAt ?? now } : null);
export const reopenRun = (run) => (run ? { ...run, finishedAt: null } : null);

/** Milliseconds on the clock: up to finish, or up to now while running. */
export const runElapsed = (run, now) => (run ? Math.max(0, (run.finishedAt ?? now) - run.startAt) : 0);

/** "4:05", "24:10", "1:02:09". */
export function clockText(ms) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** "42 min", "1 h 5 min"; under a minute reads "under 1 min". */
export function durationText(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return 'under 1 min';
  const h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}

/** Today's quick-workout sets, oldest first. */
export function quickSets(entries, day) {
  return liveEntries(entries ?? [])
    .filter((e) => e.type === 'lift_set' && e.date === day && isQuickId(e.data?.session))
    .sort((a, b) => a.updatedAt - b.updatedAt);
}

/**
 * Finish summary: { exercises: [{ name, sets: ['135 x 8', ...] }], setCount, workingCount, volume }.
 * volume = sum of weight x reps over working sets that have both (lb).
 */
export function quickSummary(entries, day) {
  const byName = new Map();
  let workingCount = 0;
  let volume = 0;
  const sets = quickSets(entries, day);
  for (const e of sets) {
    const d = e.data;
    if (!byName.has(d.exercise)) byName.set(d.exercise, []);
    byName.get(d.exercise).push(setText(d));
    if (d.kind === 'working') {
      workingCount += 1;
      if (Number.isFinite(d.weight) && Number.isFinite(d.reps)) volume += d.weight * d.reps;
    }
  }
  return {
    exercises: [...byName].map(([name, list]) => ({ name, sets: list })),
    setCount: sets.length,
    workingCount,
    volume: Math.round(volume),
  };
}

/** F77: true when today's quick workout has sets and every one is in Dropbox (exported, not edited since). */
export function quickSynced(entries, day) {
  const sets = quickSets(entries, day);
  return sets.length > 0 && sets.every((e) => !isDirty(e));
}


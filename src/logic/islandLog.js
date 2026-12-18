// Turns the live log into rows for islandField. Pure: callers pass the logical `today`.
import { addDays } from './dates.js';
import { isChecked } from './habits.js';
import { liveEntries } from './entries.js';

/**
 * The last n days, oldest first: [{ date, done: boolean[] | null }], one boolean per habit in `habits` order.
 * A day before the oldest entry still on this phone is `null` (unknown): Wipe removes exported days, and
 * a wiped day must never be drawn as a day with nothing logged.
 */
export function islandRows(entries, habits, today, n = 31) {
  const live = liveEntries(entries);
  const oldest = live.reduce((m, e) => (m === null || e.date < m ? e.date : m), null);
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - (n - 1));
    const known = date === today || (oldest !== null && date >= oldest);
    return { date, done: known ? habits.map((h) => isChecked(live, h, date)) : null };
  });
}

/** Changes only when the picture would change. Used as the cache key. */
export const rowsKey = (rows) => rows.map((r) => `${r.date}${r.done ? r.done.map(Number).join('') : '?'}`).join('|');

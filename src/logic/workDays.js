// F66 follow-up: put brief work tasks on weekdays. Pure: storage is passed in, nothing is read from the clock.
// Stored in localStorage (like the brief itself and its ticks), never in entries or exports: { "<card>:<task text>": weekday 0..6 }.
// A task is matched by its text (lowercased), not its position, because the morning brief reorders and rewrites its list.
// A task that the brief stops listing is dropped the next time a day is set; it is never shown without the brief.

export const WORK_DAYS_KEY = 'lifelog.workDays';

const isDay = (n) => Number.isInteger(n) && n >= 0 && n <= 6;
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export const workKey = (card, task) => `${card}:${norm(task)}`;

/** Saved { key: weekday }; {} on any error, and entries with a bad weekday are ignored. */
export function loadWorkDays(storage) {
  try {
    const v = JSON.parse(storage.getItem(WORK_DAYS_KEY));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, d]) => isDay(d)));
  } catch { return {}; }
}

/** Every task the brief lists right now, as [{ card, index, item }]. */
function listed(full) {
  const out = [];
  for (const card of ['kumio', 'vrs']) (full?.[card]?.nextUp ?? []).forEach((item, index) => out.push({ card, index, item }));
  return out;
}

/** Drop tasks the brief no longer lists. With no brief at all, keep everything. */
export function pruneWorkDays(map, full) {
  if (!full) return map;
  const keep = new Set(listed(full).map((x) => workKey(x.card, x.item.task)));
  return Object.fromEntries(Object.entries(map).filter(([k]) => keep.has(k)));
}

/** Put a task on a weekday; the same weekday again clears it. Returns the saved map. */
export function setWorkDay(storage, key, day, full = null) {
  const next = { ...loadWorkDays(storage) };
  if (typeof key === 'string' && key && isDay(day)) {
    if (next[key] === day) delete next[key]; else next[key] = day;
  }
  const saved = pruneWorkDays(next, full);
  try { storage.setItem(WORK_DAYS_KEY, JSON.stringify(saved)); } catch { /* storage full or blocked */ }
  return saved;
}

/** The brief tasks planned for a weekday: [{ card, index, item }], index being the tick position in that card. */
export function plannedWorkFor(full, map, weekday) {
  return listed(full).filter((x) => map[workKey(x.card, x.item.task)] === weekday);
}

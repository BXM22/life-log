// F66 stage 3: planned items on past days with nothing logged. Pure. Nothing is stored: an item is "not logged" when the
// plan said so for that date and no live entry matches. A date on or before `wipedThrough` (the newest day a Wipe cleared)
// reads 'wiped' ("Not on this phone"), because its entries may simply be gone. Today and later days are never listed.
// An item the person skipped (planSkips.js) reads 'skipped'. An entry logged later beats the skip: the item is then not listed.
//   notLoggedFor(plan, entries, dates, today, wipedThrough?, skips?)
//   pastDay(date, today)   the date when it is a real day before today, else null (the Learn form's "log for" day)

import { plannedSessionFor } from './weekPlan.js';
import { plannedAreasFor, isAreaDone } from './areaPlan.js';
import { sessionById, isQuickId } from './template.js';
import { isSkipped } from './planSkips.js';
import { addDays } from './dates.js';

export function pastDay(date, today) {
  const real = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
  return real && date < today ? date : null;
}

function workoutDone(entries, date, id) {
  return entries.some((e) => {
    if (e.type !== 'lift_set' || e.deletedAt || e.date !== date || e.data?.kind !== 'working') return false;
    return isQuickId(id) ? isQuickId(e.data?.session) : e.data?.session === id;
  });
}

/** [{ date, kind: 'workout'|'area', label, status: 'notlogged'|'skipped'|'wiped', minutes? }], oldest day first, the workout before the areas. */
export function notLoggedFor(plan, entries, dates, today, wipedThrough = null, skips = []) {
  const out = [];
  for (const date of dates) {
    if (date >= today) continue;
    const add = (item) => out.push({ date, ...item, status: wipedThrough && date <= wipedThrough ? 'wiped' : isSkipped(skips, { date, ...item }) ? 'skipped' : 'notlogged' });
    const w = plannedSessionFor(plan, date);
    const s = w.planned && w.id ? sessionById(w.id) : null;
    if (s && !workoutDone(entries, date, w.id)) add({ kind: 'workout', label: s.name });
    for (const it of plannedAreasFor(plan, date)) {
      if (!isAreaDone(entries, it.area, date)) add({ kind: 'area', label: it.area, minutes: it.minutes });
    }
  }
  return out;
}

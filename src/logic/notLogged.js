// F66 stage 3: planned items on past days with nothing logged. Pure. Nothing is stored: an item is "not logged" when the
// plan said so for that date and no live entry matches. A date on or before `wipedThrough` (the newest day a Wipe cleared)
// reads 'wiped' ("Not on this phone"), because its entries may simply be gone. Today and later days are never listed.

import { plannedSessionFor } from './weekPlan.js';
import { plannedAreasFor, isAreaDone } from './areaPlan.js';
import { sessionById, isQuickId } from './template.js';

function workoutDone(entries, date, id) {
  return entries.some((e) => {
    if (e.type !== 'lift_set' || e.deletedAt || e.date !== date || e.data?.kind !== 'working') return false;
    return isQuickId(id) ? isQuickId(e.data?.session) : e.data?.session === id;
  });
}

/** [{ date, kind: 'workout'|'area', label, status: 'notlogged'|'wiped' }], oldest day first, the workout before the areas. */
export function notLoggedFor(plan, entries, dates, today, wipedThrough = null) {
  const out = [];
  for (const date of dates) {
    if (date >= today) continue;
    const status = wipedThrough && date <= wipedThrough ? 'wiped' : 'notlogged';
    const w = plannedSessionFor(plan, date);
    const s = w.planned && w.id ? sessionById(w.id) : null;
    if (s && !workoutDone(entries, date, w.id)) out.push({ date, kind: 'workout', label: s.name, status });
    for (const it of plannedAreasFor(plan, date)) {
      if (!isAreaDone(entries, it.area, date)) out.push({ date, kind: 'area', label: it.area, status });
    }
  }
  return out;
}

// Learn-area weekly plans (F66 stage 2). Pure. The plan itself is stored by weekPlan.js (`areas` on each version);
// this file reads and edits it. One item per area per day: { minutes?, note? }. Areas are stored by name.
// Done is never stored: an item is done when a live session entry in that area exists on that date.

import { versionFor, weekdayOf, cleanAreas, MAX_AREA_MINUTES } from './weekPlan.js';
import { sessionOf } from './sessions.js';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

/** The area plans in force on a date: { [area]: { weekday: item } }. */
export const areasOf = (plan, date) => versionFor(plan, date)?.areas ?? {};

/** One area's weekday map. */
export const areaDaysOf = (areas, name) => {
  const key = Object.keys(areas ?? {}).find((k) => same(k, name));
  return key ? areas[key] : {};
};

/** The planned items for a date: [{ area, minutes: n|null, note }], in the order the areas were planned. */
export function plannedAreasFor(plan, date) {
  const d = weekdayOf(date);
  return Object.entries(areasOf(plan, date)).filter(([, days]) => days[d]).map(([area, days]) => ({
    area, minutes: days[d].minutes ?? null, note: days[d].note ?? '',
  }));
}

/** Set the same item on each chosen weekday (replacing what was there). Returns { areas } or { error }. */
export function setAreaDays(areas, name, weekdays, { minutes, note } = {}) {
  const n = clean(name);
  if (!n) return { error: 'Pick an area.' };
  const picked = [...new Set((weekdays ?? []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  if (!picked.length) return { error: 'Pick at least one day.' };
  let item = {};
  if (minutes != null && String(minutes).trim() !== '') {
    const m = Number(minutes);
    if (!(Number.isInteger(m) && m >= 1 && m <= MAX_AREA_MINUTES)) return { error: `Enter whole minutes, 1 to ${MAX_AREA_MINUTES}.` };
    item = { minutes: m };
  }
  const t = clean(note);
  const key = Object.keys(areas ?? {}).find((k) => same(k, n)) ?? n;
  const days = { ...(areas?.[key] ?? {}) };
  for (const d of picked) days[d] = t ? { ...item, note: t } : { ...item };
  return { areas: cleanAreas({ ...areas, [key]: days }) };
}

/** Remove one weekday of one area; an area left with no days goes too. */
export function clearAreaDay(areas, name, weekday) {
  const key = Object.keys(areas ?? {}).find((k) => same(k, name));
  if (!key) return areas;
  const days = { ...areas[key] };
  delete days[weekday];
  const next = { ...areas };
  if (Object.keys(days).length) next[key] = days; else delete next[key];
  return next;
}

/** Move an area's items to a new name. The same name in another case changes nothing. */
export function renameAreaIn(areas, from, to) {
  const n = clean(to);
  if (!areas?.[from] || !n || from.toLowerCase() === n.toLowerCase()) return areas;
  const next = { ...areas };
  const days = next[from];
  delete next[from];
  next[n] = days;
  return next;
}

/** Remove every item of an area (used when the area is deleted). */
export function dropAreaIn(areas, name) {
  if (!areas?.[name]) return areas;
  const next = { ...areas };
  delete next[name];
  return next;
}

/** True when a live session entry in that area exists on the date (guitar and study entries count through sessionOf). */
export function isAreaDone(entries, area, date) {
  return (entries ?? []).some((e) => {
    if (e.deletedAt || e.date !== date) return false;
    const s = sessionOf(e);
    return Boolean(s) && same(s.area, area);
  });
}

/** "3 days a week", "1 day a week" or "Not planned" for one area. */
export function areaSummary(plan, date, name) {
  const n = Object.keys(areaDaysOf(areasOf(plan, date), name)).length;
  return n ? `${n} ${n === 1 ? 'day' : 'days'} a week` : 'Not planned';
}

/** "Planned: Guitar 30 min, Coding" for the planned items not yet done on a date, or ''. */
export function plannedLine(plan, entries, date) {
  const left = plannedAreasFor(plan, date).filter((it) => !isAreaDone(entries, it.area, date));
  if (!left.length) return '';
  return `Planned: ${left.map((it) => (it.minutes ? `${it.area} ${it.minutes} min` : it.area)).join(', ')}`;
}

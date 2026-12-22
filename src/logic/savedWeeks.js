// F66 stage 4: Saved weeks. A named copy of the plan's Workout days and Learn-area items, not tied to dates, so a week
// can be reused. Using one copies it (starting today); editing the plan afterwards never edits the saved week. Pure.
//   week { id, name, updatedAt, days: { 0..6: [{ session, note? }] } | null, areas: { [area]: { 0..6: { minutes?, note? } } } }
// `days: null` means the week holds no Workout plan, so using it leaves the current Workout plan alone.

import { cleanAreas, itemCount, DAY_NAMES } from './weekPlan.js';
import { newId } from './entries.js';

export const MAX_WEEKS = 30;
export const MAX_WEEK_NAME = 60;
export { DAY_NAMES };

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

function cleanDays(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (let d = 0; d <= 6; d += 1) {
    const list = (Array.isArray(raw[d]) ? raw[d] : []).filter((it) => it && typeof it.session === 'string' && it.session)
      .map((it) => (it.note ? { session: it.session, note: String(it.note) } : { session: it.session }));
    if (list.length) out[d] = list;
  }
  return Object.keys(out).length ? out : null;
}

const isEmptyWeek = (w) => !w.days && !Object.keys(w.areas).length;

/** Any stored value in, a valid list out (junk and repeated names dropped, capped). */
export function normalizeWeeks(raw) {
  const out = [];
  for (const w of Array.isArray(raw) ? raw : []) {
    if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !w.id) continue;
    const name = clean(w.name);
    if (!name || name.length > MAX_WEEK_NAME || out.some((o) => same(o.name, name))) continue;
    const week = { id: w.id, name, updatedAt: Number(w.updatedAt) || 0, days: cleanDays(w.days), areas: cleanAreas(w.areas) };
    if (!isEmptyWeek(week)) out.push(week);
  }
  return out.slice(0, MAX_WEEKS);
}

function checkName(list, name, exceptId = null) {
  const n = clean(name);
  if (!n) return { error: 'Enter a name.' };
  if (n.length > MAX_WEEK_NAME) return { error: `Name must be ${MAX_WEEK_NAME} characters or fewer.` };
  if (list.some((w) => w.id !== exceptId && same(w.name, n))) return { error: 'You already have a saved week with that name.' };
  return { name: n };
}

/** Save a copy of { days, areas } under a name. Returns { list } (newest first) or { error }. */
export function saveWeek(list, name, { days, areas } = {}, now = Date.now()) {
  const c = checkName(list, name);
  if (c.error) return c;
  if (list.length >= MAX_WEEKS) return { error: `You can keep ${MAX_WEEKS} saved weeks. Delete one first.` };
  const week = { id: newId(), name: c.name, updatedAt: now, days: cleanDays(days), areas: cleanAreas(areas) };
  if (isEmptyWeek(week)) return { error: 'There is nothing planned to save yet.' };
  return { list: [week, ...list] };
}

export function renameWeek(list, id, name, now = Date.now()) {
  const c = checkName(list, name, id);
  if (c.error) return c;
  return { list: list.map((w) => (w.id === id ? { ...w, name: c.name, updatedAt: now } : w)) };
}

export const deleteWeek = (list, id) => list.filter((w) => w.id !== id);

/** What to commit when a week is used: { days (undefined = keep the Workout plan), areas, skipped: [area names not in Learn] }. */
export function weekToApply(week, areaNames = []) {
  const have = areaNames.map((n) => clean(n).toLowerCase());
  const areas = {};
  const skipped = [];
  for (const [name, byDay] of Object.entries(week.areas ?? {})) {
    if (have.includes(name.toLowerCase())) areas[areaNames.find((n) => same(n, name))] = byDay; else skipped.push(name);
  }
  return { days: week.days ?? undefined, areas, skipped };
}

/** "4 sessions, 2 areas", "1 area", "3 sessions". */
export function weekSummary(week) {
  const s = itemCount(week.days);
  const a = Object.keys(week.areas ?? {}).length;
  const parts = [];
  if (s) parts.push(`${s} ${s === 1 ? 'session' : 'sessions'}`);
  if (a) parts.push(`${a} ${a === 1 ? 'area' : 'areas'}`);
  return parts.join(', ');
}

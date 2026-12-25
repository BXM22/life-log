// F66 stage 4: Saved weeks. A named copy of the plan's Workout days and Learn-area items, not tied to dates, so a week
// can be reused. Using one copies it (starting today); editing the plan afterwards never edits the saved week. Pure.
//   week { id, name, updatedAt, days: { 0..6: [{ session, note? }] } | null, areas: { [area]: { 0..6: { minutes?, note? } } } }
// `days: null` means the week holds no Workout plan, so using it leaves the current Workout plan alone.
//
// Sharing: weekFile(week) -> { name, text } and importWeek(list, text) -> { list, week } or { error }.
//   A file is { kind: 'life-log-week', version: 1, week }. Nothing in it is trusted: it goes through the same cleaning as
//   stored weeks, gets a new id, and a number after its name when that name is taken.

import { cleanAreas, itemCount, DAY_NAMES, MAX_NOTE, MAX_PER_DAY } from './weekPlan.js';
import { newId } from './entries.js';

export const MAX_WEEKS = 30;
export const MAX_WEEK_NAME = 60;
export const WEEK_KIND = 'life-log-week';
export const WEEK_VERSION = 1;
export const MAX_WEEK_FILE = 100 * 1024; // bytes
const MAX_SESSION_ID = 120;
export { DAY_NAMES };

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

function cleanDays(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (let d = 0; d <= 6; d += 1) {
    const list = (Array.isArray(raw[d]) ? raw[d] : []).filter((it) => it && typeof it.session === 'string' && it.session && it.session.length <= MAX_SESSION_ID)
      .slice(0, MAX_PER_DAY)
      .map((it) => {
        const note = typeof it.note === 'string' ? clean(it.note).slice(0, MAX_NOTE) : '';
        return note ? { session: it.session, note } : { session: it.session };
      });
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

/** The file for one saved week: { name, text }. */
export function weekFile(week) {
  const slug = clean(week.name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  const { id, name, updatedAt, days, areas } = week;
  return { name: `life-log-week-${slug || 'plan'}.json`, text: JSON.stringify({ kind: WEEK_KIND, version: WEEK_VERSION, week: { id, name, updatedAt, days, areas } }, null, 2) };
}

/** "Busy week", then "Busy week (2)", "Busy week (3)", always within the length limit. */
function freeName(list, raw) {
  const base = clean(raw).slice(0, MAX_WEEK_NAME).trim() || 'Shared week';
  for (let n = 1; ; n += 1) {
    const tail = n === 1 ? '' : ` (${n})`;
    const name = `${base.slice(0, MAX_WEEK_NAME - tail.length).trim()}${tail}`;
    if (!list.some((w) => same(w.name, name))) return name;
  }
}

/** Add the week in a shared file to the list. Returns { list, week } (newest first) or { error }. */
export function importWeek(list, text, now = Date.now()) {
  let f = null;
  try { f = JSON.parse(text); } catch { return { error: 'That file is not a saved week. Pick a file that starts with life-log-week.' }; }
  if (!f || typeof f !== 'object' || f.kind !== WEEK_KIND) {
    return { error: f && typeof f === 'object' && 'schemaVersion' in f ? 'That is a full backup. Restore it from the Sync tab instead.' : 'That file is not a saved week. Pick a file that starts with life-log-week.' };
  }
  if (f.version !== WEEK_VERSION) return { error: 'That week was saved by a different version of Life Log. Update the app on both phones and share it again.' };
  if (list.length >= MAX_WEEKS) return { error: `You can keep ${MAX_WEEKS} saved weeks. Delete one first.` };
  const w = f.week && typeof f.week === 'object' ? f.week : {};
  const [week] = normalizeWeeks([{ id: newId(), name: freeName(list, typeof w.name === 'string' ? w.name : ''), updatedAt: now, days: w.days, areas: w.areas }]);
  if (!week) return { error: 'There is nothing planned in that file.' };
  return { list: [week, ...list], week };
}

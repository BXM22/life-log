// Weekly plan for the Workout area (F66 stage 1). Pure, except for the one active plan this module holds,
// the same way template.js holds the active template.
//
// Plan shape (stored with the template under retained_stats, so Wipe never touches it):
//   { versions: [{ from: 'YYYY-MM-DD', days: { 0..6: [{ session: id, note? }] } | null, areas?: { [area]: { 0..6: { minutes?, note? } } } }] }
// weekday 0 = Sunday. `days` is the Workout plan (null = no Workout plan, the built-in week applies); `areas` holds Learn-area plans
// (stage 2, see areaPlan.js): one item per area per day, the area stored by name.
// A date uses the newest version whose `from` is on or before it, so an edit only changes days from its start date on
// and earlier days keep what they had. A day with no items is a rest day. Before the first `from` (or with no plan at
// all) nothing applies and the built-in schedule is used, exactly as before F66.

import { SCHEDULE, SCHEDULE_3 } from './template.js';

export const MAX_PER_DAY = 10;
export const MAX_VERSIONS = 60;
export const MAX_NOTE = 80;
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Display order of the week: Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const weekdayOf = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

export const emptyPlan = () => ({ versions: [] });
export const hasPlan = (plan) => Boolean(plan?.versions?.length);

function cleanItem(it) {
  if (!it || typeof it.session !== 'string' || !it.session) return null;
  const note = typeof it.note === 'string' ? it.note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) : '';
  return note ? { session: it.session, note } : { session: it.session };
}

const MAX_AREA_NAME = 60;
export const MAX_AREA_MINUTES = 600;
const MAX_AREAS = 20;

function cleanAreaItem(it) {
  const out = {};
  const m = Number(it?.minutes);
  if (it && it.minutes != null && it.minutes !== '' && Number.isInteger(m) && m >= 1 && m <= MAX_AREA_MINUTES) out.minutes = m;
  const note = typeof it?.note === 'string' ? it.note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) : '';
  if (note) out.note = note;
  return out;
}

/** Area plans in, only good ones out: { [area]: { weekday: { minutes?, note? } } }. Areas with no days are dropped. */
export function cleanAreas(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [name, byDay] of Object.entries(raw)) {
    const n = String(name).replace(/\s+/g, ' ').trim();
    if (!n || n.length > MAX_AREA_NAME || !byDay || typeof byDay !== 'object') continue;
    const days = {};
    for (let d = 0; d <= 6; d += 1) if (byDay[d] && typeof byDay[d] === 'object') days[d] = cleanAreaItem(byDay[d]);
    if (Object.keys(days).length) out[n] = days;
    if (Object.keys(out).length >= MAX_AREAS) break;
  }
  return out;
}

function cleanDays(raw) {
  const out = {};
  for (let d = 0; d <= 6; d += 1) {
    const list = (Array.isArray(raw?.[d]) ? raw[d] : []).map(cleanItem).filter(Boolean).slice(0, MAX_PER_DAY);
    if (list.length) out[d] = list;
  }
  return out;
}

/** Any stored value in, a valid plan out. Bad versions are dropped; versions are sorted oldest first. */
export function normalizePlan(raw) {
  const list = Array.isArray(raw?.versions) ? raw.versions : [];
  const versions = list
    .filter((v) => v && typeof v.from === 'string' && DATE_RE.test(v.from))
    .map((v) => {
      const areas = cleanAreas(v.areas);
      return { from: v.from, days: v.days && typeof v.days === 'object' ? cleanDays(v.days) : null, ...(Object.keys(areas).length ? { areas } : {}) };
    })
    .sort((a, b) => a.from.localeCompare(b.from));
  return { versions: versions.slice(-MAX_VERSIONS) };
}

/** The version in force on a date, or null when no plan applies yet. */
export function versionFor(plan, date) {
  let found = null;
  for (const v of plan?.versions ?? []) if (v.from <= date) found = v;
  return found;
}

/** The version in force on a date, only when it holds a Workout plan. */
const workoutVersion = (plan, date) => { const v = versionFor(plan, date); return v && v.days ? v : null; };

export const planApplies = (plan, date) => workoutVersion(plan, date) !== null;

/** { planned: false } when no plan applies, else { planned: true, id } with id the session planned that day (null = rest). */
export function plannedSessionFor(plan, date) {
  const v = workoutVersion(plan, date);
  if (!v) return { planned: false, id: null };
  return { planned: true, id: v.days[weekdayOf(date)]?.[0]?.session ?? null };
}

/** The planned items for a date, or null when no plan applies. */
export function plannedItemsFor(plan, date) {
  const v = workoutVersion(plan, date);
  return v ? (v.days[weekdayOf(date)] ?? []) : null;
}

/** A new plan where the version starting on `from` is replaced (or added). An `undefined` days or areas keeps what is in force. */
export function commitPlan(plan, from, days, areas) {
  if (!DATE_RE.test(from)) return plan;
  const cur = versionFor(plan, from);
  const rest = (plan?.versions ?? []).filter((v) => v.from !== from);
  const d = days === undefined ? (cur?.days ?? null) : days;
  const a = areas === undefined ? (cur?.areas ?? {}) : areas;
  return normalizePlan({ versions: [...rest, { from, days: d, areas: a }] });
}

export const itemCount = (days) => Object.values(days ?? {}).reduce((n, l) => n + l.length, 0);
export const daysOf = (plan, date) => workoutVersion(plan, date)?.days ?? {};

/** "4 sessions a week", "Nothing planned" or "Not set". */
export function summary(plan, date) {
  const v = workoutVersion(plan, date);
  if (!v) return 'Not set';
  const n = itemCount(v.days);
  return n ? `${n} ${n === 1 ? 'session' : 'sessions'} a week` : 'Nothing planned';
}

/** Add one session to each chosen weekday. Returns { days } or { error }. With onePerDay (the default) a day that already has one is refused. */
export function addItem(days, weekdays, session, note = '', { onePerDay = true } = {}) {
  const picked = [...new Set((weekdays ?? []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  if (!picked.length) return { error: 'Pick at least one day.' };
  if (!session) return { error: 'Pick a session.' };
  const item = cleanItem({ session, note });
  const next = { ...days };
  for (const d of picked) {
    const cur = next[d] ?? [];
    if (onePerDay && cur.length) return { error: `${DAY_NAMES[d]} already has a session. Replace it or pick another day.` };
    if (cur.length >= MAX_PER_DAY) return { error: `${DAY_NAMES[d]} is full: ${MAX_PER_DAY} is the most a day can hold.` };
    next[d] = [...cur, item];
  }
  return { days: next };
}

/** Remove every item on one weekday (rest day). */
export function removeItem(days, weekday) {
  const next = { ...days };
  delete next[weekday];
  return next;
}

/** Plan days from a weekday map { weekday: sessionId }. */
export function seedDays(map) {
  const out = {};
  for (const [d, id] of Object.entries(map ?? {})) if (id) out[d] = [{ session: id }];
  return out;
}

// Ready-made weeks. Push and Pull use the quick-workout names; Legs is the built-in Lower session.
export const STARTERS = [
  { id: 'ul4', name: 'Upper/Lower 4-day', blurb: 'Upper A, Lower, Upper B, Upper C', map: SCHEDULE },
  { id: 'ul3', name: 'Upper/Lower 3-day', blurb: 'Upper A, Lower, Upper B', map: SCHEDULE_3 },
  { id: 'fb3', name: 'Full body 3-day', blurb: 'The same quick workout, a rest day between each', map: { 1: '__quick:full', 3: '__quick:full', 5: '__quick:full' } },
  { id: 'ppl', name: 'Push, Pull, Legs', blurb: 'One of each a week', map: { 1: '__quick:push', 3: '__quick:pull', 5: 'lower' } },
  { id: 'blank', name: 'Blank', blurb: 'An empty week to fill in yourself', map: {} },
];

/** The days for a starter id, or null for an unknown one. */
export function starterDays(id) {
  const s = STARTERS.find((x) => x.id === id);
  return s ? seedDays(s.map) : null;
}

// The one active plan (set at boot and after every edit), read by workout.js through sessionForDate.
let active = emptyPlan();
export const getWeekPlan = () => active;
export function setWeekPlan(plan) { active = normalizePlan(plan); }

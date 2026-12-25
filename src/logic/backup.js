// Backup and restore logic. Pure: no storage, no clock.
//
// A backup is plain JSON: { schemaVersion, createdAt, entries, habits, exports, plans?, weeks?, appearance? }.
// plans (the weekly plan) and weeks (Saved weeks) are optional and only written when there is something in them; a file that
// carries them is schemaVersion 2, any other file stays 1. This app reads both, so old backups restore unchanged.
// appearance (palette, Today goal and layout) is written only when it differs from the default. It does not raise the version,
// because an older app ignores keys it does not know.
// Restore never deletes: it merges by id and the newer updatedAt wins, so restoring an old
// backup on top of newer data cannot lose anything, and restored entries keep exportedAt/exportId.

import { toDateString } from './dates.js';
import { normalizePlan, hasPlan } from './weekPlan.js';
import { normalizeWeeks } from './savedWeeks.js';
import { normalizeAppearance } from './appearance.js';

export const SCHEMA_VERSION = 1;
export const SCHEMA_VERSION_PLANS = 2;
const ENTRY_TYPES = new Set(['habit_check', 'weigh_in', 'guitar', 'lift_set', 'meal', 'note', 'study', 'session']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The palette, goal and layout someone chose, or null when all three are still the default (or the value is unusable). */
export function chosenAppearance(raw) {
  const { palette, goal, layout } = normalizeAppearance(raw);
  const def = normalizeAppearance(null);
  return palette === def.palette && goal === def.goal && layout === def.layout ? null : { palette, goal, layout };
}

/** Build the backup object from everything saved on the phone. */
export function buildBackup({ entries = [], habits = [], exports = [], plans = null, weeks = [], appearance = null }, now) {
  const look = chosenAppearance(appearance);
  const withPlans = hasPlan(plans);
  const withWeeks = Array.isArray(weeks) && weeks.length > 0;
  return {
    schemaVersion: withPlans || withWeeks ? SCHEMA_VERSION_PLANS : SCHEMA_VERSION, createdAt: now, entries, habits, exports,
    ...(withPlans ? { plans } : {}), ...(withWeeks ? { weeks } : {}), ...(look ? { appearance: look } : {}),
  };
}

/** life-log-backup-YYYY-MM-DD.json */
export function backupFilename(now) {
  return `life-log-backup-${toDateString(now)}.json`;
}

function checkEntry(e, i) {
  const bad = (why) => { throw new Error(`Backup entry ${i + 1} is invalid: ${why}.`); };
  if (!e || typeof e !== 'object') bad('not an object');
  if (typeof e.id !== 'string' || !e.id) bad('missing id');
  if (!ENTRY_TYPES.has(e.type)) bad(`unknown type "${e.type}"`);
  if (typeof e.date !== 'string' || !DATE_RE.test(e.date)) bad('bad date');
  if (!e.data || typeof e.data !== 'object') bad('missing data');
  if (typeof e.updatedAt !== 'number' || !Number.isFinite(e.updatedAt)) bad('bad updatedAt');
}

/** Parse and validate backup text. Throws a plain-language Error if it cannot be used. */
export function parseBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('That file is not a Life Log backup (not valid JSON).'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('That file is not a Life Log backup.');
  if (b.schemaVersion !== SCHEMA_VERSION && b.schemaVersion !== SCHEMA_VERSION_PLANS) {
    throw new Error(`Unsupported backup version ${b.schemaVersion}. This app reads versions ${SCHEMA_VERSION} and ${SCHEMA_VERSION_PLANS}.`);
  }
  if (!Array.isArray(b.entries)) throw new Error('Backup is missing its entries list.');
  b.entries.forEach(checkEntry);
  const habits = Array.isArray(b.habits) ? b.habits : [];
  habits.forEach((h, i) => {
    if (!h || typeof h.id !== 'string' || typeof h.name !== 'string') throw new Error(`Backup habit ${i + 1} is invalid.`);
  });
  const exports = Array.isArray(b.exports) ? b.exports : [];
  exports.forEach((x, i) => {
    if (!x || typeof x.filename !== 'string') throw new Error(`Backup export record ${i + 1} is invalid.`);
  });
  // Bad plans, weeks or appearance are dropped, never fatal: the entries are what matters.
  return { schemaVersion: b.schemaVersion, createdAt: b.createdAt ?? null, entries: b.entries, habits, exports, plans: normalizePlan(b.plans), weeks: normalizeWeeks(b.weeks), appearance: chosenAppearance(b.appearance) };
}

/**
 * Merge a parsed backup into the current data. Returns new { entries, habits, exports, plans, weeks, appearance }.
 * - entries: by id; the newer updatedAt wins; a tie keeps the current copy
 * - habits: union by id; current copy wins
 * - exports: union by filename; current copy wins
 * - plans: plan versions united by start date; current copy wins on the same date
 * - weeks: Saved weeks by id; the newer updatedAt wins; repeated names and the 30 limit are applied after
 * - appearance: the backup's look applies only when this phone still has the default palette, goal and layout; onboarded is always true after a restore
 * Nothing that exists now is ever removed.
 */
export function mergeBackup(current, backup) {
  const entries = new Map((current.entries || []).map((e) => [e.id, e]));
  for (const e of backup.entries) {
    const have = entries.get(e.id);
    if (!have || e.updatedAt > have.updatedAt) entries.set(e.id, e);
  }
  const habits = new Map((current.habits || []).map((h) => [h.id, h]));
  for (const h of backup.habits || []) if (!habits.has(h.id)) habits.set(h.id, h);
  const exports = new Map((current.exports || []).map((x) => [x.filename, x]));
  for (const x of backup.exports || []) if (!exports.has(x.filename)) exports.set(x.filename, x);
  const versions = new Map(normalizePlan(current.plans).versions.map((v) => [v.from, v]));
  for (const v of normalizePlan(backup.plans).versions) if (!versions.has(v.from)) versions.set(v.from, v);
  const weeks = new Map(normalizeWeeks(current.weeks).map((w) => [w.id, w]));
  for (const w of normalizeWeeks(backup.weeks)) { const have = weeks.get(w.id); if (!have || w.updatedAt > have.updatedAt) weeks.set(w.id, w); }
  return {
    entries: [...entries.values()], habits: [...habits.values()], exports: [...exports.values()],
    plans: normalizePlan({ versions: [...versions.values()] }), weeks: normalizeWeeks([...weeks.values()].sort((a, b) => b.updatedAt - a.updatedAt)),
    appearance: { ...normalizeAppearance(chosenAppearance(current.appearance) || chosenAppearance(backup.appearance)), onboarded: true },
  };
}

// Planned items the person chose to skip (F66). Pure: storage and today's date are passed in.
// Kept in localStorage on this phone only, never in entries, exports or the backup, so a skip cannot touch a streak.
//   stored: ["2026-12-21|area|guitar", ...]  (date, kind, lowercased label), pruned to the last 60 days on every change
//   loadSkips(storage) | saveSkips(storage, list) | isSkipped(list, item) | addSkip(list, item, today) | removeSkip(list, item)
//   item: { date, kind: 'workout'|'area', label }

import { addDays } from './dates.js';

export const SKIPS_KEY = 'lifelog.planSkips';
export const KEEP_SKIP_DAYS = 60;
const SHAPE = /^\d{4}-\d{2}-\d{2}\|(workout|area)\|.+$/;

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const keyOf = ({ date, kind, label } = {}) => `${date}|${kind}|${norm(label)}`;

/** Saved skips; [] when nothing is stored or the value is damaged. */
export function loadSkips(storage) {
  try {
    const v = JSON.parse(storage.getItem(SKIPS_KEY));
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string' && SHAPE.test(k)) : [];
  } catch { return []; }
}

/** Returns true if saved, false if storage refused. */
export function saveSkips(storage, list) {
  try { storage.setItem(SKIPS_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

export const isSkipped = (list, item) => (list ?? []).includes(keyOf(item));

/** A new list with the item in it and anything older than 60 days dropped. A malformed item is ignored. */
export function addSkip(list, item, today) {
  const oldest = addDays(today, -KEEP_SKIP_DAYS);
  const kept = (list ?? []).filter((k) => k.slice(0, 10) >= oldest);
  const key = keyOf(item);
  return SHAPE.test(key) && !kept.includes(key) ? [...kept, key] : kept;
}

export const removeSkip = (list, item) => (list ?? []).filter((k) => k !== keyOf(item));

// Metronome (F46): the parts that need no sound. Pure; the caller passes the storage and the clock.
//   clampBpm(value, fallback)        whole BPM 30 to 300; the fallback when the value is not a number
//   isBpmLabel(label)                true when an area's metric is a tempo ("Best BPM", "bpm")
//   beatsDue({ next, bpm, now, ahead })  the beats to schedule now, and when the following one falls
//   loadBpm(storage) / saveBpm(storage, bpm)  the last tempo, kept on this phone
// The sound itself is made in src/ui/practiceActions.js.

export const BPM_KEY = 'lifelog.metroBpm';
export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const DEFAULT_BPM = 80;

export function clampBpm(value, fallback = DEFAULT_BPM) {
  const n = String(value ?? '').trim() === '' ? NaN : Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(MAX_BPM, Math.max(MIN_BPM, n)) : fallback;
}

export const isBpmLabel = (label) => /\bbpm\b/i.test(String(label ?? ''));

/**
 * Times are seconds on one clock. Returns { times, next }: every beat before now + ahead, and the first one after that.
 * Beats whose time has already passed (the page was asleep) are dropped, never played in a burst; the pulse keeps its phase.
 */
export function beatsDue({ next, bpm, now, ahead }) {
  const gap = 60 / clampBpm(bpm);
  let t = next;
  if (t < now) t += Math.ceil((now - t) / gap) * gap;
  const times = [];
  for (; t < now + ahead; t += gap) times.push(t);
  return { times, next: t };
}

export function loadBpm(storage) {
  try { return clampBpm(storage.getItem(BPM_KEY)); } catch { return DEFAULT_BPM; }
}

export function saveBpm(storage, bpm) {
  try { storage.setItem(BPM_KEY, String(clampBpm(bpm))); return true; } catch { return false; }
}

// Today's work card: reads the morning brief JSON and words its labels.
// Pure helpers plus a local cache; nothing here touches the network or throws.
import { addDays, toDateString } from './dates.js';

export const BRIEF_KEY = 'lifelog.brief';
export const FETCH_MS = 30 * 60 * 1000; // wait this long between downloads

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STAMP = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === 'string';
const isCount = (v) => Number.isInteger(v) && v >= 0;
// addDays rolls an impossible date such as Feb 30 over to a real one, so a real date comes back unchanged.
const isDate = (v) => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v;
const isStamp = (v) => isText(v) && isDate(STAMP.exec(v)?.[1]) && !Number.isNaN(Date.parse(v));

/** Parse the raw brief. Returns { ok: true, stale, ...fields } or { ok: false, reason }. */
export function parseBrief(text, todayIso) {
  const bad = (reason) => ({ ok: false, reason });
  let j;
  try { j = JSON.parse(text); } catch { return bad('invalid JSON'); }
  if (!isObject(j)) return bad('not an object');
  if (j.schemaVersion !== 1) return bad('unsupported schemaVersion');
  const { kumio, vrs } = j;
  if (!isObject(kumio)) return bad('bad kumio');
  if (!isObject(vrs)) return bad('bad vrs');
  const checks = [
    ['generatedAt', isStamp(j.generatedAt)],
    ['forDate', isDate(j.forDate)],
    ['kumio.startDate', isDate(kumio.startDate)],
    ['kumio.kickoff', isText(kumio.kickoff)],
    ['kumio.focus', isText(kumio.focus)],
    ['vrs.nextCheckIn', isStamp(vrs.nextCheckIn)],
    ['vrs.m1DemoStart', isDate(vrs.m1DemoStart)],
    ['vrs.top', Array.isArray(vrs.top) && vrs.top.every(isText)],
    ['vrs.waitingOnEric', isCount(vrs.waitingOnEric)],
    ['inboxFlags', isCount(j.inboxFlags)],
  ];
  const failed = checks.find(([, ok]) => !ok);
  if (failed) return bad(`bad ${failed[0]}`);
  return {
    ok: true,
    stale: j.forDate < todayIso,
    forDate: j.forDate,
    generatedAt: j.generatedAt,
    kumio: { startDate: kumio.startDate, kickoff: kumio.kickoff.trim(), focus: kumio.focus.trim() },
    vrs: {
      nextCheckIn: vrs.nextCheckIn,
      m1DemoStart: vrs.m1DemoStart,
      top: vrs.top.map((s) => s.trim()).filter(Boolean).slice(0, 3),
      waitingOnEric: vrs.waitingOnEric,
    },
    inboxFlags: j.inboxFlags,
  };
}

/** Whole days from today to a date, negative when past. Date-only strings parse as UTC, so DST cannot shift it. */
export const daysUntil = (dateIso, todayIso) => (Date.parse(dateIso) - Date.parse(todayIso)) / 86400000;

export function kumioChip(startDate, todayIso) {
  const days = daysUntil(startDate, todayIso);
  if (days > 1) return `Starts in ${days} days`;
  if (days === 1) return 'Starts tomorrow';
  return `Week ${Math.floor(-days / 7) + 1}`;
}

export function demoLabel(m1DemoStart, todayIso) {
  const days = daysUntil(m1DemoStart, todayIso);
  if (days < 0) return '';
  if (days === 0) return 'demo today';
  return days === 1 ? 'demo tomorrow' : `demo in ${days} days`;
}

// Built by hand: toLocaleTimeString can put a narrow no-break space before AM and PM.
const dayText = (dateIso) => `${MONTHS[Number(dateIso.slice(5, 7)) - 1]} ${Number(dateIso.slice(8, 10))}`;
const timeText = (ms) => {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export function checkInLabel(nextCheckIn, now) {
  const at = Date.parse(nextCheckIn);
  if (at < now) return '';
  const date = toDateString(at);
  const today = toDateString(now);
  const day = date === today ? 'today' : date === addDays(today, 1) ? 'tomorrow' : dayText(date);
  return `Check-in ${day}, ${timeText(at)}`;
}

export function updatedLabel(brief, now) {
  if (brief.stale) return `From ${dayText(brief.forDate)}, sync your brief`;
  const at = Date.parse(brief.generatedAt);
  const date = toDateString(at);
  return date === toDateString(now) ? `Updated ${timeText(at)}` : `Updated ${dayText(date)}, ${timeText(at)}`;
}

/** The raw text is cached, not the parsed brief, so staleness is worked out again on every draw. */
export function loadBrief(storage) {
  try { return storage.getItem(BRIEF_KEY); } catch { return null; }
}
export function saveBrief(storage, text) {
  try { storage.setItem(BRIEF_KEY, text); return true; } catch { return false; }
}

/** True when enough time has passed since the last download try. */
export const fetchDue = (lastFetchAt, now) => !lastFetchAt || now - lastFetchAt >= FETCH_MS;

// Full morning brief (brief.json): parser, labels and view-only check-offs.
// Pure helpers plus a small local cache; nothing here touches the network, the DOM or entries,
// and nothing throws. The older today.json parser lives in briefCard.js and is left alone.
import { addDays, toDateString } from './dates.js';

export const FULL_BRIEF_KEY = 'lifelog.briefFull';
export const CHECKS_KEY = 'lifelog.briefChecks';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MIN_MS = 60000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;
const STALE_MS = 2 * DAY_MS;
const PRUNE_DAYS = 7;
const TZ = 'America/Los_Angeles';

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v;
const toMs = (now) => (now instanceof Date ? now.getTime() : Number(now));
const arr = (v) => (Array.isArray(v) ? v : []);
const strList = (v) => arr(v).map(str).filter(Boolean);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

const STATES = { good: 'good', green: 'good', ok: 'good', warn: 'warn', amber: 'warn', yellow: 'warn', bad: 'bad', red: 'bad' };
const state = (v) => STATES[str(v).toLowerCase()] || '';

const whatsNew = (v) => arr(v).map((x) => (typeof x === 'string'
  ? { date: '', source: '', sender: '', gist: str(x) }
  : isObject(x) ? { date: str(x.date), source: str(x.source), sender: str(x.sender), gist: str(x.gist) } : null))
  .filter((x) => x && (x.date || x.source || x.sender || x.gist));

const nextUp = (v) => arr(v).map((x) => {
  if (typeof x === 'string') return { task: str(x), short: str(x), reason: '', blocked: false };
  if (!isObject(x)) return null;
  const task = str(x.task) || str(x.short);
  return { task, short: str(x.short) || task, reason: str(x.reason), blocked: x.blocked === true };
}).filter((x) => x && x.task);

const deliverables = (v) => arr(v).filter(isObject)
  .map((x) => ({ tag: str(x.tag), status: str(x.status), state: state(x.state) }))
  .filter((x) => x.tag || x.status);

function parseKumio(k) {
  if (!isObject(k)) return null;
  const m = k.milestone;
  return {
    startDate: str(k.startDate), project: str(k.project), terms: str(k.terms), kickoff: str(k.kickoff), week: str(k.week),
    milestone: isObject(m) ? { id: str(m.id), target: str(m.target), state: state(m.state) } : null,
    standupDue: str(k.standupDue), openItems: strList(k.openItems), whatsNew: whatsNew(k.whatsNew),
    nextUp: nextUp(k.nextUp), waitingOn: strList(k.waitingOn), deliverables: deliverables(k.deliverables),
  };
}

function parseCheckIn(c) {
  if (!isObject(c)) return null;
  const { weekday, hour, minute } = c;
  return isInt(weekday, 0, 6) && isInt(hour, 0, 23) && isInt(minute, 0, 59) ? { weekday, hour, minute } : null;
}

function parseVrs(v) {
  if (!isObject(v)) return null;
  const r = v.repo;
  return {
    updatedAt: str(v.updatedAt), checkIn: parseCheckIn(v.checkIn),
    m1DemoStart: str(v.m1DemoStart), m1DemoEnd: str(v.m1DemoEnd), m1Payment: str(v.m1Payment), weekLabel: str(v.weekLabel),
    whatsNew: whatsNew(v.whatsNew), deliverables: deliverables(v.deliverables), waitingOnEric: strList(v.waitingOnEric),
    nextUp: nextUp(v.nextUp),
    repo: isObject(r) ? { branch: str(r.branch), lastCommit: str(r.lastCommit), uncommitted: str(r.uncommitted) } : null,
  };
}

function parseInbox(i) {
  const items = arr(i?.items).filter(isObject)
    .map((x) => ({ from: str(x.from), subject: str(x.subject), tag: str(x.tag), threadId: str(x.threadId) }))
    .filter((x) => x.from || x.subject);
  return { items, note: str(i?.note) };
}

const monthDay = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;

/** 'Updated 2 h ago' from an ISO stamp; '' when missing or invalid. */
function updatedText(generatedAt, nowMs) {
  const t = Date.parse(generatedAt);
  if (!generatedAt || Number.isNaN(t) || !Number.isFinite(nowMs)) return '';
  const d = nowMs - t;
  if (d < MIN_MS) return 'Updated just now';
  if (d < HOUR_MS) return `Updated ${Math.floor(d / MIN_MS)} min ago`;
  if (d < DAY_MS) return `Updated ${Math.floor(d / HOUR_MS)} h ago`;
  return `Updated ${Math.floor(d / DAY_MS)} d ago`;
}

/**
 * Parse the raw brief.json text. Returns { ok: false, reason } for empty, invalid JSON or a
 * non-object; otherwise { ok: true, ...normalized fields }. Unknown schemaVersion still parses.
 * kumio and vrs are read from `work` (the real file) or the top level.
 */
export function parseFullBrief(text, todayIso, now) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'empty' };
  let j;
  try { j = JSON.parse(text); } catch { return { ok: false, reason: 'invalid JSON' }; }
  if (!isObject(j)) return { ok: false, reason: 'not an object' };
  const nowMs = toMs(now);
  const generatedAt = str(j.generatedAt);
  const forDate = str(j.forDate);
  const genMs = Date.parse(generatedAt);
  const oldByTime = Number.isFinite(genMs) && Number.isFinite(nowMs) && nowMs - genMs > STALE_MS;
  const oldByDate = isDate(forDate) && isDate(todayIso) && forDate < todayIso;
  const stale = oldByTime || oldByDate;
  let staleText = '';
  if (stale) {
    const from = oldByDate ? forDate : toDateString(genMs);
    staleText = `This brief is from ${monthDay(from)}. Run the morning brief to refresh.`;
  }
  const work = isObject(j.work) ? j.work : {};
  return {
    ok: true,
    schemaVersion: j.schemaVersion ?? null,
    forDate, generatedAt,
    updatedText: updatedText(generatedAt, nowMs),
    stale, staleText,
    kumio: parseKumio(work.kumio ?? j.kumio),
    vrs: parseVrs(work.vrs ?? j.vrs),
    inbox: parseInbox(j.inbox),
    weather: isObject(j.weather) ? j.weather : null,
  };
}

/** 'Demo today' / 'Demo tomorrow' / 'Demo in 3 days'; '' when past or invalid. */
export function daysUntilText(dateIso, todayIso, noun = 'Demo') {
  if (!isDate(dateIso) || !isDate(todayIso)) return '';
  const n = Math.round((Date.parse(dateIso) - Date.parse(todayIso)) / DAY_MS);
  if (n < 0) return '';
  if (n === 0) return `${noun} today`;
  if (n === 1) return `${noun} tomorrow`;
  return `${noun} in ${n} days`;
}

let laFormat = null;
/** LA wall clock for an instant: { wd, y, mo, d, h, mi } or null. */
function laParts(ms) {
  try {
    laFormat ??= new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    });
    const p = Object.fromEntries(laFormat.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { wd: DAYS.indexOf(p.weekday), y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute };
  } catch { return null; }
}
/** LA wall time expressed as if it were UTC, minus the real instant (the zone offset in ms). */
function laOffset(ms) {
  const p = laParts(ms);
  return p ? Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(ms / MIN_MS) * MIN_MS : 0;
}

const clock = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;

/**
 * 'Check-in Wed 9:30 AM · in 2 d' for the next weekly {weekday, hour, minute} in Los Angeles.
 * '· in 5 h' under a day away, '· in 20 min' under an hour, 'Check-in now' during that minute.
 */
export function checkInText(checkIn, now) {
  const c = parseCheckIn(checkIn);
  const nowMs = toMs(now);
  if (!c || !Number.isFinite(nowMs)) return '';
  const p = laParts(nowMs);
  if (!p || p.wd < 0) return '';
  const week = 7 * 1440;
  const delta = (c.weekday * 1440 + c.hour * 60 + c.minute - (p.wd * 1440 + p.h * 60 + p.mi) + week) % week;
  if (delta === 0) return 'Check-in now';
  // Target wall time as fake-UTC, then convert with the offset in force at the target (DST safe).
  const wallTarget = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) + delta * MIN_MS;
  let at = wallTarget - laOffset(nowMs + delta * MIN_MS);
  at = wallTarget - laOffset(at);
  const left = at - nowMs;
  let rel;
  if (left < HOUR_MS) rel = `in ${Math.max(1, Math.ceil(left / MIN_MS))} min`;
  else if (left < DAY_MS) rel = `in ${Math.floor(left / HOUR_MS)} h`;
  else rel = `in ${Math.floor(delta / 1440) + (c.hour * 60 + c.minute < p.h * 60 + p.mi ? 1 : 0)} d`;
  return `Check-in ${DAYS[c.weekday]} ${clock(c.hour, c.minute)} · ${rel}`;
}

export const checkKey = (forDate, card, index) => `${forDate}:${card}:${index}`;

/** Saved check-offs as { key: true }; {} on any error or garbage. */
export function loadChecks(storage) {
  try {
    const v = JSON.parse(storage.getItem(CHECKS_KEY));
    if (!isObject(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, on]) => on === true));
  } catch { return {}; }
}

/**
 * Flip one check-off and save. Keys whose date is more than 7 days older than the newest key are
 * dropped so the map cannot grow forever. Returns the new map. View-only: entries are untouched.
 */
export function toggleCheck(storage, key) {
  const next = { ...loadChecks(storage) };
  if (typeof key === 'string' && key) {
    if (next[key]) delete next[key];
    else next[key] = true;
  }
  const dates = Object.keys(next).map((k) => k.split(':')[0]).filter(isDate).sort();
  if (dates.length) {
    const cutoff = addDays(dates[dates.length - 1], -PRUNE_DAYS);
    for (const k of Object.keys(next)) {
      const d = k.split(':')[0];
      if (!isDate(d) || d < cutoff) delete next[k];
    }
  }
  try { storage.setItem(CHECKS_KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
  return next;
}

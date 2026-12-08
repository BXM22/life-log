// Today's work card (F73). Shows the morning brief's work priorities, read-only. Nothing here writes to Dropbox.
//   html:    briefCardHtml(state)
//   runner:  createBriefSync({ state, render }) fetches the brief when the app opens or comes back to the foreground.
//            It tries the full brief (brief.json) first and falls back to today.json; the full panel is workPanel.js.
//   actions: toggleBrief, briefCheck, briefMore, briefInbox (view-only state, never entries or exports)

import { logicalDate } from '../logic/dates.js';
import {
  parseBrief, kumioChip, demoLabel, checkInLabel, updatedLabel, loadBrief, saveBrief, fetchDue,
} from '../logic/briefCard.js';
import { FULL_BRIEF_KEY, parseFullBrief, toggleCheck } from '../logic/brief.js';
import { BRIEF_PATH, BRIEF_FULL_PATH, downloadText, isConnected } from '../dropbox/dropbox.js';
import { esc } from './format.js';
import { chevronRight } from './icons.js';

const OPEN_KEY = 'lifelog.briefOpen';
const INBOX_KEY = 'lifelog.briefInboxOpen';
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const chip = (text) => (text ? `<span class="brief-chip">${esc(text)}</span>` : '');
const errorLine = (error) => (error ? `<p class="brief-error">${esc(error)}</p>` : '');

function kumioHtml(kumio, today) {
  return `<div class="brief-sec"><div class="brief-sechead"><h3 class="brief-k">Kumio</h3>${chip(kumioChip(kumio.startDate, today))}</div></div>`;
}

function vrsHtml(vrs, today, now) {
  const tasks = vrs.top.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join('');
  const dates = [checkInLabel(vrs.nextCheckIn, now), demoLabel(vrs.m1DemoStart, today)].filter(Boolean).join(', ');
  if (!tasks && !dates) return '';
  return `<div class="brief-sec"><h3 class="brief-k">VRS</h3>${tasks ? `<ul class="brief-tasks">${tasks}</ul>` : ''}${chip(capital(dates))}</div>`;
}

export function briefCardHtml(state, {
  connected = isConnected(), today = logicalDate(Date.now(), state.dayStartHour), now = Date.now(),
} = {}) {
  if (!connected) return '';
  const { text, error = '', open = true } = state.brief || {};
  const brief = text ? parseBrief(text, today) : { ok: false };
  if (!brief.ok) return errorLine(error);

  const { kumio, vrs } = brief;
  const updated = updatedLabel(brief, now);
  // Collapsed, the one line carries whatever matters most: a fix to make, an old brief, then the work itself.
  const summary = open ? '' : error || (brief.stale && updated) || vrs.top[0] || '';
  const head = `<h2 class="brief-title"><button class="brief-head" data-action="toggleBrief" aria-expanded="${open}">
    <span class="brief-name">Today's work</span><span class="brief-sum">${esc(summary)}</span>${chevronRight}</button></h2>`;
  if (!open) return `<div class="panel brief-card">${head}</div>`;
  return `<div class="panel brief-card">${head}<div class="brief-body">${kumioHtml(kumio, today)}${vrsHtml(vrs, today, now)}
    <p class="brief-updated">${esc(updated)}</p>${errorLine(error)}</div></div>`;
}

// Storage can be blocked, in which case even reading `localStorage` throws.
const guarded = (fn, fallback) => {
  try { return fn(); } catch { return fallback; }
};

const todayOf = (state) => logicalDate(Date.now(), state.dayStartHour);
const parseFull = (state, text) => (text ? parseFullBrief(text, todayOf(state), Date.now()) : { ok: false });
const weatherOf = (full) => (full.ok && full.weather && typeof full.weather === 'object' ? full.weather : null);

/** deps: { state, render }. Sets state.brief from the cached copies, so the card shows offline. */
export function createBriefSync({ state, render }) {
  let busy = false;
  let lastFetchAt = 0; // memory only, so every app open fetches

  state.brief = {
    text: guarded(() => loadBrief(localStorage), null),
    fullText: guarded(() => localStorage.getItem(FULL_BRIEF_KEY), null),
    error: '',
    open: guarded(() => localStorage.getItem(OPEN_KEY), null) !== 'false',
    inboxOpen: guarded(() => localStorage.getItem(INBOX_KEY), null) === 'true',
    more: {}, // section name -> true once "Show N more" is tapped; memory only
  };
  state.briefWeather = weatherOf(parseFull(state, state.brief.fullText));

  /** The full brief. Returns true when a fresh copy parsed, or the failure: 'gone' (missing or unparseable) or 'other'. */
  async function fetchFull() {
    let fresh;
    try {
      fresh = await downloadText(BRIEF_FULL_PATH);
    } catch (err) {
      return err?.code === 'not_found' ? 'gone' : 'other';
    }
    const full = parseFull(state, fresh);
    if (!full.ok) return 'gone';
    guarded(() => localStorage.setItem(FULL_BRIEF_KEY, fresh), false);
    state.brief.fullText = fresh;
    state.briefWeather = weatherOf(full);
    state.brief.error = '';
    return true;
  }

  async function fetchToday() {
    const { text } = state.brief;
    try {
      const fresh = await downloadText(BRIEF_PATH);
      if (parseBrief(fresh, todayOf(state)).ok) {
        guarded(() => saveBrief(localStorage, fresh), false);
        state.brief.text = fresh;
      }
      state.brief.error = '';
      return true;
    } catch (err) {
      if (err?.code === 'missing_scope') state.brief.error = err.message;
      else if (err?.code === 'not_found') state.brief.error = text ? '' : err.message;
      // Anything else, offline included: keep the cached copy and say nothing.
      return false;
    }
  }

  async function fetchBrief() {
    const { text, fullText, error } = state.brief;
    const full = await fetchFull();
    if (full !== true && await fetchToday() && full === 'gone') {
      // brief.json is gone or broken but today.json loaded, so show today.json rather than an old full brief.
      state.brief.fullText = null;
      state.briefWeather = null;
      guarded(() => localStorage.removeItem(FULL_BRIEF_KEY));
    }
    const b = state.brief;
    return b.text !== text || b.fullText !== fullText || b.error !== error;
  }

  async function run() {
    if (busy || !isConnected() || !fetchDue(lastFetchAt, Date.now())) return;
    busy = true;
    lastFetchAt = Date.now();
    try {
      if (await fetchBrief()) render();
    } catch { /* a failed render must not break app start */ } finally {
      busy = false;
    }
  }

  function toggleBrief() {
    state.brief.open = !state.brief.open;
    guarded(() => localStorage.setItem(OPEN_KEY, String(state.brief.open)));
  }

  // The app redraws after every action, so these only change state.
  function briefCheck(el) {
    const key = el?.dataset?.key;
    if (key) guarded(() => toggleCheck(localStorage, key));
  }
  function briefMore(el) {
    const sec = el?.dataset?.sec;
    if (sec) state.brief.more = { ...state.brief.more, [sec]: !state.brief.more?.[sec] };
  }
  function briefInbox() {
    state.brief.inboxOpen = !state.brief.inboxOpen;
    guarded(() => localStorage.setItem(INBOX_KEY, String(state.brief.inboxOpen)));
  }

  return { run, actions: { toggleBrief, briefCheck, briefMore, briefInbox } };
}

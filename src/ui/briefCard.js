// Today's work card (F73). Shows the morning brief's work priorities, read-only. Nothing here writes to Dropbox.
//   html:    briefCardHtml(state)
//   runner:  createBriefSync({ state, render }) fetches the brief when the app opens or comes back to the foreground
//   actions: toggleBrief

import { logicalDate } from '../logic/dates.js';
import {
  parseBrief, kumioChip, demoLabel, checkInLabel, updatedLabel, loadBrief, saveBrief, fetchDue,
} from '../logic/briefCard.js';
import { BRIEF_PATH, downloadText, isConnected } from '../dropbox/dropbox.js';
import { esc } from './format.js';
import { chevronRight } from './icons.js';

const OPEN_KEY = 'lifelog.briefOpen';
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const chip = (text) => (text ? `<span class="brief-chip">${esc(text)}</span>` : '');
const errorLine = (error) => (error ? `<p class="brief-error">${esc(error)}</p>` : '');

function kumioHtml(kumio, today) {
  return `<div class="brief-sec"><div class="brief-sechead"><h3 class="brief-k">Kumio</h3>${chip(kumioChip(kumio.startDate, today))}</div>
    ${kumio.focus ? `<p class="brief-focus">${esc(kumio.focus)}</p>` : ''}</div>`;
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
  const summary = open ? '' : error || (brief.stale && updated) || kumio.focus || vrs.top[0] || '';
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

/** deps: { state, render }. Sets state.brief from the cached copy, so the card shows offline. */
export function createBriefSync({ state, render }) {
  let busy = false;
  let lastFetchAt = 0; // memory only, so every app open fetches

  state.brief = {
    text: guarded(() => loadBrief(localStorage), null),
    error: '',
    open: guarded(() => localStorage.getItem(OPEN_KEY), null) !== 'false',
  };

  async function fetchBrief() {
    const { text, error } = state.brief;
    try {
      const fresh = await downloadText(BRIEF_PATH);
      if (parseBrief(fresh, logicalDate(Date.now(), state.dayStartHour)).ok) {
        guarded(() => saveBrief(localStorage, fresh), false);
        state.brief.text = fresh;
      }
      state.brief.error = '';
    } catch (err) {
      if (err?.code === 'missing_scope') state.brief.error = err.message;
      else if (err?.code === 'not_found') state.brief.error = text ? '' : err.message;
      // Anything else, offline included: keep the cached copy and say nothing.
    }
    return state.brief.text !== text || state.brief.error !== error;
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

  return { run, actions: { toggleBrief } };
}

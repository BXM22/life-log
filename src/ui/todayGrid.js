// TODAY top row (Morning Brief layout): Readiness hero, Body & practice, Habits, Sync.
//   html:    todayGridHtml(state, { day, now })
//   actions: toggleHabit, openManageHabits, syncNow (existing handlers; no new actions)
//   styles:  src/styles/today-grid.css (all classes start with .tg-)

import { isChecked } from '../logic/habits.js';
import { streakWithStats } from '../logic/retainedStats.js';
import { habitShare, habitDots, bodyStats, syncStats } from '../logic/todayStats.js';
import { esc, streakText } from './format.js';
import { chevronRight } from './icons.js';

const DASH = '—';

/** "YYYY-MM-DD" -> local Date at noon (avoids DST edge shifts). */
function toDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

/** "Monday, Dec 7" */
export const longDate = (iso) => toDate(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
/** "Dec 7" */
const shortDate = (iso) => toDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
/** "Mon" */
const weekday = (iso) => toDate(iso).toLocaleDateString('en-US', { weekday: 'short' });

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const lbText = (v) => (num(v) == null ? DASH : `${Math.round(v * 10) / 10} lb`);
const kicker = (text) => `<p class="tg-kicker">${esc(text)}</p>`;

/** One short weather line from an unknown-shape object, or '' when nothing usable. */
export function weatherLine(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return '';
  const pick = (...keys) => keys.map((k) => w[k]).find((v) => (typeof v === 'string' && v.trim()) || num(v) != null);
  const temp = num(pick('temp', 'tempF', 'temperature', 'now'));
  const summary = pick('summary', 'condition', 'conditions', 'text', 'desc', 'description');
  const parts = [temp != null ? `${Math.round(temp)}°` : '', typeof summary === 'string' ? summary.trim() : ''].filter(Boolean);
  return parts.join(' · ');
}

function ring(pct, size = 64) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, num(pct) ?? 0));
  const off = c * (1 - p / 100);
  return `<svg class="tg-ring" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <circle class="tg-ring-track" cx="32" cy="32" r="${r}" fill="none" stroke-width="7"/>
    <circle class="tg-ring-fill" cx="32" cy="32" r="${r}" fill="none" stroke-width="7" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 32 32)"/>
  </svg>`;
}

function heroCard(state, day) {
  const { done = 0, total = 0, pct = 0 } = habitShare(state.entries, state.habits, day) || {};
  const wx = weatherLine(state.briefWeather);
  const label = total ? `${done} of ${total} habits done` : 'No habits yet';
  return `<section class="tg-card tg-hero" aria-label="Readiness">
    ${kicker('Readiness')}
    <h2 class="tg-title">${esc(longDate(day))}</h2>
    <div class="tg-ring-row" role="img" aria-label="${esc(label)}">
      ${ring(pct)}
      <div class="tg-ring-txt"><span class="tg-ring-pct">${Math.round(num(pct) ?? 0)}%</span>
        <span class="tg-ring-sub">${total ? `${done}/${total} habits` : 'No habits yet'}</span></div>
    </div>
    ${wx ? `<p class="tg-wx">${esc(wx)}</p>` : ''}
  </section>`;
}

function stat(k, v, s) {
  return `<div class="tg-stat"><span class="tg-stat-k">${esc(k)}</span><span class="tg-stat-v">${esc(v)}</span>${s ? `<span class="tg-stat-s">${esc(s)}</span>` : ''}</div>`;
}

function bodyCard(state, day) {
  const b = bodyStats(state.entries, day, state.stats) || {};
  const goal = num(b.goal) ?? 170;
  const toGoal = num(b.toGoal);
  let weightSub = '';
  if (b.latest && toGoal != null) weightSub = toGoal > 0 ? `${Math.round(toGoal * 10) / 10} lb to ${goal}` : 'at goal';
  const guitar = num(b.guitarWeekMin);
  const bpm = num(b.bestBpm30);
  return `<section class="tg-card tg-body" aria-label="Body and practice">
    ${kicker('Body & practice')}
    <h2 class="tg-title">This week</h2>
    <div class="tg-stats">
      ${stat('Weight', lbText(b.latest?.lb), weightSub)}
      ${stat('Lowest', lbText(b.lowest?.lb), b.lowest?.date ? shortDate(b.lowest.date) : '')}
      ${stat('Guitar this week', guitar == null ? DASH : `${guitar} min`, '')}
      ${stat('Best BPM', bpm == null ? DASH : String(bpm), '30 days')}
    </div>
  </section>`;
}

const DOT_WORD = { done: 'done', missed: 'missed', none: 'no entry' };

function dots(state, habit, day) {
  const list = habitDots(state.entries, habit, day, 7) || [];
  const items = list.map((d) => {
    const status = DOT_WORD[d.status] ? d.status : 'none';
    return `<span class="tg-dot is-${status}" role="img" aria-label="${esc(`${weekday(d.date)}: ${DOT_WORD[status]}`)}"></span>`;
  }).join('');
  return `<span class="tg-dots" role="group" aria-label="${esc(`${habit.name}, last 7 days`)}">${items}</span>`;
}

function habitsCard(state, day) {
  const manage = `<button class="tg-manage" data-action="openManageHabits"><span>Manage habits</span>${chevronRight}</button>`;
  if (!state.habits.length) {
    return `<section class="tg-card tg-habits" aria-label="Habits">${kicker('Habits')}
      <h2 class="tg-title">No habits yet</h2><p class="tg-empty">Add one to start a streak.</p>${manage}</section>`;
  }
  const rows = state.habits.map((h) => {
    const checked = isChecked(state.entries, h, day);
    const streak = streakText(streakWithStats(state.entries, h.name, day, state.stats));
    return `<li class="tg-habit${checked ? ' is-checked' : ''}">
      <label class="tg-check"><input type="checkbox" data-action="toggleHabit" data-habit="${esc(h.id)}" ${checked ? 'checked' : ''}>
        <span class="tg-habit-txt"><span class="tg-habit-name">${esc(h.name)}</span>${streak ? `<span class="tg-streak">${esc(streak)}</span>` : ''}</span></label>
      ${dots(state, h, day)}
    </li>`;
  }).join('');
  const { done = 0, total = 0, pct = 0 } = habitShare(state.entries, state.habits, day) || {};
  const wx = weatherLine(state.briefWeather);
  return `<section class="tg-card tg-habits" aria-label="Habits">${kicker('Habits')}
    <div class="tg-habhead"><span class="tg-mini" role="img" aria-label="${esc(`${Math.round(num(pct) ?? 0)} percent of habits done`)}">${ring(pct, 36)}</span>
      <h2 class="tg-title">${done} of ${total} done</h2>${wx ? `<span class="tg-wx tg-wx-in">${esc(wx)}</span>` : ''}</div>
    <ul class="tg-habit-list">${rows}</ul>${manage}</section>`;
}

function syncCard(state, now) {
  const s = syncStats({ entries: state.entries, lastExportAt: state.lastExportAt, now }) || {};
  const n = num(s.unexportedDays) ?? 0;
  const pending = n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} not exported` : 'Everything exported';
  return `<section class="tg-card tg-sync${n > 0 ? '' : ' is-idle'}" aria-label="Sync">
    ${kicker('Sync')}
    <h2 class="tg-title">${esc(s.agoText || 'Never synced')}</h2>
    <p class="tg-sync-n${n > 0 ? ' is-pending' : ''}">${esc(pending)}</p>
    <button class="btn" data-action="syncNow">Sync now</button>
  </section>`;
}

/** The four-card top row of the Today tab. `day` is the logical ISO date, `now` is ms. */
export function todayGridHtml(state, { day, now } = {}) {
  const s = { ...state, entries: state?.entries || [], habits: state?.habits || [] };
  const t = now ?? Date.now();
  return `<div class="tg-grid">${heroCard(s, day)}${bodyCard(s, day)}${habitsCard(s, day)}${syncCard(s, t)}</div>`;
}

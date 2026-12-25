// TODAY tab. A list of sections in the order the goal or the user's own layout sets (layoutFor in logic/goals.js):
// habits, body, sync, workout, work, log, learn, notes, recent. Neighboring log, learn and notes share one tile panel.
//   html:    todayView(state)
//   state:   appearance (optional; without it the Balanced layout is used)
//   actions: toggleHabit, toggleRestDay, openManageHabits, openTodayWin, wSheetOpen, wSessionClear, syncNow, tab, demo, stOpen

import { logicalDate } from '../logic/dates.js';
import { isChecked, isRestDay } from '../logic/habits.js';
import { liveEntries } from '../logic/entries.js';
import * as workout from '../logic/workout.js';
import { sessionById, isQuickId } from '../logic/template.js';
import { runElapsed, clockText, durationText } from '../logic/quickRun.js';
import { recentHeader, logSummary, learnSummary, notesSummary } from '../logic/todayWin.js';
import { getWeekPlan } from '../logic/weekPlan.js';
import { plannedLine } from '../logic/areaPlan.js';
import { layoutFor, leadFacts } from '../logic/goals.js';
import { esc } from './format.js';
import { chevronRight, swapIcon } from './icons.js';
import { todayWindow } from './todayWindows.js';
import { quickAddButton, quickAddSheet } from './quickAddView.js';
import { manageHabitsSheet } from './manageHabitsView.js';
import { sheetLayer } from './workoutSheets.js';
import { workPanelHtml } from './workPanel.js';
import { habitsCard, bodyCard, syncCard } from './todayGrid.js';
import { islandHtml } from './islandHtml.js';

const today = (state) => logicalDate(Date.now(), state.dayStartHour);
const SWITCH = 'data-action="wSheetOpen" data-sheet="switch"';

function restButton(state) {
  const habit = state.habits.find((h) => h.id === 'workout');
  if (!habit) return '';
  const day = today(state);
  const rest = isRestDay(state.entries, habit, day);
  if (isChecked(state.entries, habit, day) && !rest) return '';
  return `<button class="btn secondary" data-action="toggleRestDay">${rest ? 'Undo rest day' : 'Rest day'}</button>`;
}

const QUICK = '<button class="btn secondary wcard-quick" data-action="wQuickStart">Quick workout</button>';

// F75: today's quick workout, running (live clock, Resume) or finished (duration).
function quickCard(state, s, day) {
  const run = state.qwRun && state.qwRun.day === day ? state.qwRun : null;
  if (run?.finishedAt) {
    return `<div class="panel wcard"><p class="wcard-k">Today's workout</p><h2 class="wcard-name">${esc(s.name)}</h2>
      <p class="wcard-focus">Done in ${esc(durationText(runElapsed(run, Date.now())))}.</p>
      <div class="wcard-btns"><button class="btn secondary" data-action="qwResume">See summary</button></div></div>`;
  }
  const clock = run ? `<span class="wcard-clock" data-qw-clock data-start="${run.startAt}">${clockText(runElapsed(run, Date.now()))}</span>` : '';
  return `<div class="panel wcard"><div class="wcard-top"><div><p class="wcard-k">Quick workout running</p><h2 class="wcard-name">${clock || esc(s.name)}</h2></div>
      <button class="btn secondary wcard-switch" ${SWITCH}>${swapIcon}<span>Switch</span></button></div>
    <div class="wcard-btns"><button class="btn" data-action="qwResume">Resume workout</button></div></div>`;
}

function workoutCard(state, s, day) {
  const from = typeof workout.switchedFrom === 'function' ? workout.switchedFrom(state) : null;
  if (s && isQuickId(s.id)) return quickCard(state, s, day);
  if (!s) {
    return `<div class="panel wcard"><p class="wcard-k">Today's workout</p>
      <p class="wcard-focus">No lifting scheduled. BJJ, rest or a walk.</p>
      ${islandHtml(state, 'day', day)}
      <div class="wcard-btns"><button class="btn" ${SWITCH}>Pick a workout</button>${QUICK}${restButton(state)}</div></div>`;
  }
  return `<div class="panel wcard"><div class="wcard-top"><div><p class="wcard-k">Today's workout</p><h2 class="wcard-name">${esc(s.name)}</h2></div>
      <button class="btn secondary wcard-switch" ${SWITCH}>${swapIcon}<span>Switch</span></button></div>
    <p class="wcard-focus">${esc(s.focus)}</p>
    ${islandHtml(state, 'day', day)}
    ${from ? `<p class="wcard-from">Switched from ${esc(from)} <button class="linkbtn" data-action="wSessionClear">Undo</button></p>` : ''}
    <div class="wcard-btns"><button class="btn" data-action="startWorkout">Start workout</button>${QUICK}${restButton(state)}</div></div>`;
}

const ico = (d) => `<svg class="prow-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  log: ico('<path d="M4 12h16a8 8 0 0 1-16 0zM9 8c0-1.500 1.500-1.500 1.500-3M13 8c0-1.500 1.500-1.500 1.500-3"/>'),
  learn: ico('<path d="M20 4l-7 7M18.500 2.500l3 3M12.500 8.500c-1.500-1-3.500-.5-4 1.200-.3 1-1 1.300-2.200 1.500C3.500 11.800 2.500 14.500 4 17.500s5 4 7.500 2.500c1.800-1.100 1.600-2.700 2-3.700.4-1 1.500-1.200 2.200-2.300.8-1.400.2-3-1-4z"/>'),
  notes: ico('<path d="M6 4h12v16l-4-3H6z"/>'),
};

// The Learn row: today's minutes, plus what the weekly plan still has for today (F66 stage 2).
function learnText(state, day, running) {
  let base = learnSummary(state.entries, day, running);
  if (layoutFor(state.appearance).lead === 'learn') base = base.replace(/^\d+ min today: /, ''); // the line above already has the minutes
  const planned = running ? '' : plannedLine(getWeekPlan(), state.entries, day);
  if (!planned) return base;
  return base === learnSummary([], day) ? planned : `${base}. ${planned}`;
}

const timerRunning = (state) => state.practice?.startAt != null;
const quickRunning = (state, day) => Boolean(state.qwRun && state.qwRun.day === day && !state.qwRun.finishedAt);

const TILES = {
  log: (state, day) => ['Log', logSummary(state.entries, day)],
  learn: (state, day) => ['Learn', learnText(state, day, timerRunning(state) ? (state.practice.area || true) : false)],
  notes: (state) => ['Notes', notesSummary(state.entries)],
};

function tilesPanel(state, day, ids) {
  return `<div class="panel prows">${ids.map((win) => {
    const [title, text] = TILES[win](state, day);
    return `<button class="prow" data-action="openTodayWin" data-win="${win}">${ICONS[win]}
    <span class="prow-txt"><span class="prow-t">${title}</span><span class="prow-s">${esc(text)}</span></span>${chevronRight}</button>`;
  }).join('')}</div>`;
}

function recentRow(recent) {
  if (!recent.length) return '<div class="recent-empty"><p class="note">No entries yet.</p><button class="btn secondary" data-action="demo">Load demo data</button></div>';
  return `<button class="recent" data-tab="history" data-action="tab"><span class="recent-t">Recent entries</span><span class="recent-n">${esc(recentHeader(recent.length))}</span>${chevronRight}</button>`;
}

// The goal's metric as one line over a trail: solid up to where you are, dotted for the rest. No trail without a stored target.
// The Habits card already opens with its own count, so that lead only needs the line when the card is hidden.
function leadLine(state, day, lead, shown) {
  if (lead === 'habits' && shown.includes('habits')) return '';
  const f = leadFacts(lead, state, day);
  if (!f) return '';
  const trail = f.share == null ? '' : `<span class="tl-trail" style="--at:${Math.round(f.share * 100)}%" aria-hidden="true"></span>`;
  return `<div class="tl-lead">${trail}<p><span>${esc(f.text)}</span>${f.side ? `<span class="tl-side">${esc(f.side)}</span>` : ''}</p></div>`;
}

const NOTHING = `<div class="tl-none"><p>Nothing to show on Today right now.</p>
    <button class="btn secondary" data-action="stOpen" data-page="layout">Choose sections in Settings</button></div>`;

/** Section ids to show, in order. Something in progress always shows, even when its section is hidden. */
function shownSections(state, day, { order, hidden }) {
  const busy = { workout: quickRunning(state, day), learn: timerRunning(state) };
  return order.filter((id) => !hidden.includes(id) || busy[id]);
}

export function todayView(state) {
  if (state.todayWin) return `${todayWindow(state, today(state))}${quickAddSheet(state)}`; // Log, Learn or Notes window
  const day = today(state);
  const layout = layoutFor(state.appearance);
  const shown = shownSections(state, day, layout);
  const section = {
    habits: () => habitsCard(state, day),
    body: () => bodyCard(state, day),
    sync: () => syncCard(state, Date.now()),
    workout: () => {
      const id = workout.shownSessionId(workout.pickedFor(state, day), day, state.planDays); // today's pick (incl. a quick workout), else the plan, active template or schedule (null on a rest day)
      return workoutCard(state, id && sessionById(id), day);
    },
    work: () => workPanelHtml(state),
    recent: () => recentRow(liveEntries(state.entries)),
  };
  const parts = []; // HTML strings, or an array of tile ids still being collected
  for (const id of shown) {
    const last = parts[parts.length - 1];
    if (!TILES[id]) { const html = section[id](); if (html) parts.push(html); } else if (Array.isArray(last)) last.push(id); else parts.push([id]);
  }
  const body = parts.map((p) => (Array.isArray(p) ? tilesPanel(state, day, p) : p)).join('\n    ');
  return `<div class="today">${leadLine(state, day, layout.lead, shown)}${body || NOTHING}</div>
    ${quickAddButton()}${quickAddSheet(state)}${manageHabitsSheet(state)}${sheetLayer(state)}`;
}

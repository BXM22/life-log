// TODAY tab (Morning Brief layout): top cards (Readiness, Body & practice, Habits, Sync), workout card, Today's work panel, Log/Learn/Notes panel, Recent row.
//   html:    todayView(state)
//   actions: toggleHabit, toggleRestDay, openManageHabits, openTodayWin, wSheetOpen, wSessionClear, syncNow, tab, demo

import { logicalDate } from '../logic/dates.js';
import { isChecked, isRestDay } from '../logic/habits.js';
import { liveEntries } from '../logic/entries.js';
import * as workout from '../logic/workout.js';
import { sessionById, isQuickId } from '../logic/template.js';
import { runElapsed, clockText, durationText } from '../logic/quickRun.js';
import { recentHeader, logSummary, learnSummary, notesSummary } from '../logic/todayWin.js';
import { getWeekPlan } from '../logic/weekPlan.js';
import { plannedLine } from '../logic/areaPlan.js';
import { esc } from './format.js';
import { chevronRight, swapIcon } from './icons.js';
import { todayWindow } from './todayWindows.js';
import { quickAddButton, quickAddSheet } from './quickAddView.js';
import { manageHabitsSheet } from './manageHabitsView.js';
import { sheetLayer } from './workoutSheets.js';
import { workPanelHtml } from './workPanel.js';
import { todayGridHtml } from './todayGrid.js';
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
  const base = learnSummary(state.entries, day, running);
  const planned = running ? '' : plannedLine(getWeekPlan(), state.entries, day);
  if (!planned) return base;
  return base === learnSummary([], day) ? planned : `${base}. ${planned}`;
}

function rowsPanel(state, day) {
  const p = state.practice;
  const running = p && p.startAt != null ? (p.area || true) : false;
  const row = (win, title, text) => `<button class="prow" data-action="openTodayWin" data-win="${win}">${ICONS[win]}
    <span class="prow-txt"><span class="prow-t">${title}</span><span class="prow-s">${esc(text)}</span></span>${chevronRight}</button>`;
  return `<div class="panel prows">${row('log', 'Log', logSummary(state.entries, day))}${row('learn', 'Learn', learnText(state, day, running))}${row('notes', 'Notes', notesSummary(state.entries))}</div>`;
}

function recentRow(recent) {
  if (!recent.length) return '<div class="recent-empty"><p class="note">No entries yet.</p><button class="btn secondary" data-action="demo">Load demo data</button></div>';
  return `<button class="recent" data-tab="history" data-action="tab"><span class="recent-t">Recent entries</span><span class="recent-n">${esc(recentHeader(recent.length))}</span>${chevronRight}</button>`;
}

export function todayView(state) {
  if (state.todayWin) return `${todayWindow(state, today(state))}${quickAddSheet(state)}`; // Log, Learn or Notes window
  const day = today(state);
  const recent = liveEntries(state.entries);
  const id = workout.shownSessionId(workout.pickedFor(state, day), day, state.planDays); // today's pick (incl. a quick workout), else the plan, active template or schedule (null on a rest day)
  const s = id && sessionById(id);
  return `<div class="today">${todayGridHtml(state, { day, now: Date.now() })}
    ${workoutCard(state, s, day)}
    ${workPanelHtml(state)}
    ${rowsPanel(state, day)}
    ${recentRow(recent)}</div>
    ${quickAddButton()}${quickAddSheet(state)}${manageHabitsSheet(state)}${sheetLayer(state)}`;
}

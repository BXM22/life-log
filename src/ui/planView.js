// WORKOUT tab, F66 stages 1 and 2: the Weekly plan page (Workout, then the Learn areas in planAreaView.js) (Monday to Sunday), its add / edit, start and clear sheets, and the More menu.
//   html:    planPage(state) -> page + sheet + menu; planLink(state) -> the row on the Templates page and Settings
//   actions: planOpen | planClose | planMenuToggle | planAddOpen | planEditOpen | planPickSession | planToggleDay | planSave |
//            planRemove | planStartOpen | planStartPick | planClearAsk | planClear | planSheetClose | planUndo, see planActions.js.
// Styles: src/styles/w3-plan.css (.wp-*), plus the shared .w2- page, sheet and menu rules. Mock-ups: WP-plan-* on the redesign canvas.

import { getSessions, sessionById, quickId, scheduleFor } from '../logic/template.js';
import { weekday } from '../logic/workout.js';
import { logicalDate } from '../logic/dates.js';
import { getWeekPlan, hasPlan, planApplies, daysOf, itemCount, summary, STARTERS, WEEK_ORDER, DAY_NAMES, MAX_NOTE } from '../logic/weekPlan.js';
import { esc, backButton } from './format.js';
import { frame, sheetHead, areaSection, areaSheet } from './planAreaView.js';
import { saveWeekSheet, weeksSheet, workTodos } from './planWeeksView.js';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']; // by weekday, 0 = Sunday
const PLUS = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';
const DOTS = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';
const CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';

const dayOf = (state) => logicalDate(Date.now(), state.dayStartHour);
const shortName = (n) => String(n).replace(/\s*\(.*?\)/g, '').trim();

/** Name and a one-line preview for a planned session id. A deleted session still shows, marked as removed. */
export function sessionLabel(id) {
  const s = sessionById(id);
  if (!s) return { name: 'Removed session', sub: 'Pick another session for this day', gone: true };
  const names = s.exercises.map((e) => shortName(e.name)).filter(Boolean);
  if (!names.length) return { name: s.name, sub: s.quick ? 'Starts empty. Add exercises as you go.' : 'No exercises yet' };
  const shown = names.slice(0, 3).join(', ');
  return { name: s.name, sub: names.length > 3 ? `${shown} and ${names.length - 3} more` : shown };
}

const count = (s) => `${s.exercises.length} exercise${s.exercises.length === 1 ? '' : 's'}`;

function dayRow(d, items, isToday) {
  const name = DAY_NAMES[d];
  const add = `<button class="wp-add" data-action="planAddOpen" data-day="${d}" aria-label="Add to ${name}">${PLUS}</button>`;
  const head = `<div class="wp-dayhead"><span class="wp-dayname${items.length ? ' on' : ''}">${name}</span>${isToday ? '<span class="wp-today">Today</span>' : ''}${items.length ? '' : '<span class="wp-rest">Rest</span>'}<span class="wp-sp"></span>${add}</div>`;
  const cards = items.map((it) => {
    const l = sessionLabel(it.session);
    return `<button class="wp-card${l.gone ? ' gone' : ''}" data-action="planEditOpen" data-day="${d}" aria-label="Edit ${esc(l.name)} on ${name}">
      <span class="wp-card-t"><b>${esc(l.name)}</b><small>${esc(l.sub)}</small>${it.note ? `<small class="wp-note">${esc(it.note)}</small>` : ''}</span>${CHEV}</button>`;
  }).join('');
  return `<li class="wp-day${items.length ? '' : ' empty'}">${head}${cards}</li>`;
}

function noPlanCard(state) {
  const sched = scheduleFor(state.planDays);
  const text = WEEK_ORDER.filter((d) => sched[d]).map((d) => `${DAY_NAMES[d].slice(0, 3)} ${sessionById(sched[d])?.name ?? ''}`).join(', ');
  return `<div class="wp-empty"><b>No weekly plan yet</b>
    <p>Your week follows Lifting days per week (${state.planDays}): ${esc(text)}.</p>
    <p>Start a plan to choose your own days. It begins today; earlier days stay as they were.</p>
    <button class="btn" data-action="planStartOpen">Start a plan</button></div>`;
}

function emptyPlanCard() {
  return `<div class="wp-empty"><b>Nothing planned</b><p>Tap a plus to add one session, or start from a ready-made week.</p>
    <button class="btn" data-action="planStartOpen">Start a plan</button></div>`;
}

function sessionPicker(draft) {
  const all = getSessions();
  const mine = all.filter((s) => s.id.startsWith('c-'));
  const program = all.filter((s) => !s.id.startsWith('c-'));
  const row = (id, name, sub) => `<button class="wp-pick${draft.session === id ? ' on' : ''}" role="radio" aria-checked="${draft.session === id}" data-action="planPickSession" data-id="${esc(id)}"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`;
  const group = (title, list) => list.length ? `<h3 class="wp-group">${title}</h3>${list.map((s) => row(s.id, s.name, count(s))).join('')}` : '';
  return `<div role="radiogroup" aria-label="Session">${group('Your program', program)}${group('Your own sessions', mine)}
    <h3 class="wp-group">Quick workout</h3>${row(quickId(), 'Quick workout', 'Starts empty. Add exercises as you go.')}</div>`;
}

function dayChips(state, draft) {
  const days = daysOf(getWeekPlan(), dayOf(state));
  return `<h3 class="wp-group">Days</h3><div class="wp-chips" role="group" aria-label="Days">${WEEK_ORDER.map((d) => {
    const has = (days[d] ?? []).length > 0;
    const on = draft.days.includes(d);
    return `<button class="wp-chip${on ? ' on' : ''}${has ? ' has' : ''}" data-action="planToggleDay" data-day="${d}" aria-pressed="${on}" ${has ? 'disabled' : ''} aria-label="${DAY_NAMES[d]}${has ? ', already has a session' : ''}">${LETTERS[d]}${has ? '<i aria-hidden="true"></i>' : ''}</button>`;
  }).join('')}</div><p class="w2-sub">A dot marks a day that already has a session. Edit that session to change it.</p>`;
}

function itemSheet(state) {
  const draft = state.planDraft;
  if (!draft) return '';
  const editing = state.planSheet === 'edit';
  const n = draft.days.length;
  const err = state.planErr ? `<p class="wp-err" role="alert">${esc(state.planErr)}</p>` : '';
  const dayPart = editing
    ? `<h3 class="wp-group">Day</h3><p class="wp-fixed">${DAY_NAMES[draft.editDay]}</p>`
    : dayChips(state, draft);
  const body = `${sessionPicker(draft)}${dayPart}
    <label class="lbl" for="plan-note">Notes (optional)</label>
    <input id="plan-note" class="field" maxlength="${MAX_NOTE}" placeholder="Warm up first" autocomplete="off" value="${esc(draft.note)}">${err}
    <div class="pair">${editing ? '<button class="btn secondary" data-action="planRemove">Remove</button>' : ''}
      <button class="btn" data-action="planSave" ${draft.session && (editing || n) ? '' : 'disabled'}>${editing ? 'Save changes' : n > 1 ? `Add to ${n} days` : n === 1 ? 'Add to 1 day' : 'Add'}</button></div>`;
  return frame(editing ? 'Edit a planned workout' : 'Add a workout', sheetHead(editing ? 'Edit workout' : 'Add a workout') + body);
}

function weekStrip(map) {
  return `<span class="wp-strip" aria-hidden="true">${WEEK_ORDER.map((d) => `<i class="${map[d] ? 'on' : ''}">${LETTERS[d]}</i>`).join('')}</span>`;
}

function startSheet(state) {
  const suggest = state.planDays === 3 ? 'ul3' : 'ul4';
  const rows = STARTERS.map((s) => `<div class="wp-start${s.id === suggest ? ' suggested' : ''}">
      ${s.id === suggest ? `<span class="wp-tag">Suggested: you lift ${state.planDays} days a week</span>` : ''}
      <b>${esc(s.name)}</b><small>${esc(s.blurb)}</small>${weekStrip(s.map)}
      <button class="btn${s.id === suggest ? '' : ' secondary'}" data-action="planStartPick" data-id="${s.id}">${s.id === 'blank' ? 'Start blank' : 'Use this plan'}</button></div>`).join('');
  return frame('Start a plan', `${sheetHead('Start a plan')}<p class="w2-sub">You can change every day after you pick. The plan starts today.</p>${rows}`);
}

function clearSheet(state) {
  const n = itemCount(daysOf(getWeekPlan(), dayOf(state)));
  return frame('Clear the Workout plan?', `${sheetHead('Clear the Workout plan?')}
    <p class="w2-sub">This removes all ${n} planned ${n === 1 ? 'session' : 'sessions'}, starting today. Your logged workouts, streaks and saved templates stay.</p>
    <div class="pair"><button class="btn secondary" data-action="planSheetClose">Keep plan</button><button class="btn" data-action="planClear">Clear plan</button></div>`);
}

function moreMenu(live) {
  return `<div class="w2-menu-scrim" data-action="planMenuToggle"></div>
    <div class="w2-menu w2-menu-wide" role="menu" aria-label="More">
      <button class="w2-item" role="menuitem" data-action="planStartOpen"><b>Start a plan</b><small>Replace this week with a ready-made one</small></button>
      <button class="w2-item" role="menuitem" data-action="planWeekSaveOpen"><b>Save this week</b><small>Keep a copy to use again</small></button>
      <button class="w2-item" role="menuitem" data-action="planWeeksOpen"><b>Saved weeks</b><small>Start from one you saved</small></button>
      ${live ? '<button class="w2-item danger" role="menuitem" data-action="planClearAsk"><b>Clear plan</b><small>Remove every planned session</small></button>' : ''}
    </div>`;
}

/** The Workout plan page with whichever sheet or menu is open. */
export function planPage(state) {
  const day = dayOf(state);
  const plan = getWeekPlan();
  const live = hasPlan(plan) && planApplies(plan, day);
  const days = live ? daysOf(plan, day) : {};
  const empty = live && itemCount(days) === 0;
  const sub = live ? summary(plan, day) : 'Not set';
  const list = live && !empty
    ? `<ol class="wp-week">${WEEK_ORDER.map((d) => dayRow(d, days[d] ?? [], weekday(day) === d)).join('')}</ol>
       <button class="btn wp-addbtn" data-action="planAddOpen">${PLUS}Add planned item</button>`
    : '';
  const body = !live ? noPlanCard(state) : empty ? emptyPlanCard() : '';
  const sheet = state.planSheet === 'add' || state.planSheet === 'edit' ? itemSheet(state)
    : state.planSheet === 'start' ? startSheet(state) : state.planSheet === 'clear' ? clearSheet(state)
    : state.planSheet === 'area' ? areaSheet(state)
    : state.planSheet === 'saveWeek' ? saveWeekSheet(state) : state.planSheet === 'weeks' ? weeksSheet(state) : '';
  return `<div class="w2-page wp-page">
    <div class="backrow wp-top">${backButton('planClose', 'Back to templates')}
      <button class="wp-more" data-action="planMenuToggle" aria-label="More" aria-haspopup="menu" aria-expanded="${Boolean(state.planMenu)}">${DOTS}</button></div>
    <h2 class="subtitle">Weekly plan</h2>
    <p class="wp-banner">Changes start today. Earlier days stay as you logged them.</p>
    <h3 class="wp-h">Workout</h3><p class="wp-sub">${esc(sub)}</p>
    ${body}${list}
    ${areaSection(state, day)}
    ${workTodos(state, day)}
  </div>${state.planMenu ? moreMenu(live) : ''}${sheet}`;
}

/** A row that opens the plan: on the Templates page and in Settings. */
export function planLink(state, cls = 'w2-item') {
  return `<button class="${cls} wp-link" data-action="planOpen"><b>Weekly plan</b><small>${esc(summary(getWeekPlan(), dayOf(state)))}</small>${CHEV}</button>`;
}

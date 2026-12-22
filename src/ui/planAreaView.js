// F66 stage 2 views for Learn-area plans:
//   areaSection(state, day)  the "Learn areas" list on the Weekly plan page (planView.js)
//   areaSheet(state)         the sheet that plans one area: days, minutes, note
//   plannedToday(state, day) the "Planned today" block at the top of the Learn window (learnView.js)
//   frame, sheetHead         the sheet shell shared with planView.js
// Actions: planAreaOpen | planAreaDay | planAreaMin | planAreaSave | planAreaRemove (planActions.js), planLog | planFill (learnActions.js).
// Styles: src/styles/w3-plan.css (.wp-*, .lp-*).

import { esc } from './format.js';
import { chipRow } from './winParts.js';
import { getWeekPlan, WEEK_ORDER, DAY_NAMES, MAX_NOTE, MAX_AREA_MINUTES } from '../logic/weekPlan.js';
import { areasOf, areaDaysOf, areaSummary, plannedAreasFor, isAreaDone } from '../logic/areaPlan.js';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']; // by weekday, 0 = Sunday
const CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
const TICK = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';

export const frame = (label, inner) => `<div class="qa-scrim" data-action="planSheetClose"></div>
  <div class="qa-sheet w2-sheet wp-sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="w2-grab" aria-hidden="true"></div>${inner}</div>`;
export const sheetHead = (title) => `<div class="wp-sheet-head"><h2>${esc(title)}</h2><button class="w2-sheet-x" data-action="planSheetClose" aria-label="Close">&times;</button></div>`;

/** One line per area: its name, how many days it is planned and a Monday-to-Sunday strip. */
export function areaSection(state, day) {
  const list = Array.isArray(state.areas) ? state.areas : [];
  const head = '<h3 class="wp-h">Learn areas</h3>';
  if (!list.length) return `${head}<p class="wp-sub2">Add an area in Learn, then plan the days you want to work on it.</p>`;
  const plan = getWeekPlan();
  const rows = list.map((a) => {
    const days = areaDaysOf(areasOf(plan, day), a.name);
    const sum = areaSummary(plan, day, a.name);
    const strip = `<span class="wp-strip" aria-hidden="true">${WEEK_ORDER.map((d) => `<i class="${days[d] ? 'on' : ''}">${LETTERS[d]}</i>`).join('')}</span>`;
    return `<button class="wp-area" data-action="planAreaOpen" data-area="${esc(a.name)}" aria-label="Plan ${esc(a.name)}, ${esc(sum)}">
      <span class="wp-area-t"><b>${esc(a.name)}</b><small>${esc(sum)}</small>${strip}</span>${CHEV}</button>`;
  }).join('');
  return `${head}<div class="wp-areas">${rows}</div>`;
}

/** The area plan sheet. Days are toggles; one target and note apply to every picked day. */
export function areaSheet(state) {
  const a = state.planArea;
  if (!a) return '';
  const err = state.planErr ? `<p class="wp-err" role="alert">${esc(state.planErr)}</p>` : '';
  const chips = `<div class="wp-chips" role="group" aria-label="Days">${WEEK_ORDER.map((d) => {
    const on = a.days.includes(d);
    return `<button class="wp-chip${on ? ' on' : ''}" data-action="planAreaDay" data-day="${d}" aria-pressed="${on}" aria-label="${DAY_NAMES[d]}">${LETTERS[d]}</button>`;
  }).join('')}</div>`;
  const mins = chipRow([15, 30, 45, 60].map((m) => ({ label: `${m} min`, selected: String(a.minutes) === String(m), action: 'planAreaMin', data: { min: m } })), { label: 'Minutes' });
  const hint = a.mixed ? 'These days had different targets. Saving gives every picked day the same one.' : 'Leave minutes empty for no target. Then tapping the day opens the Learn form.';
  const body = `<h3 class="wp-group">Days</h3>${chips}
    <label class="lbl" for="plan-amin">Minutes (optional)</label>
    <input id="plan-amin" class="field" type="number" inputmode="numeric" step="1" min="1" max="${MAX_AREA_MINUTES}" value="${esc(a.minutes)}">${mins}
    <p class="w2-sub">${esc(hint)}</p>
    <label class="lbl" for="plan-anote">Notes (optional)</label>
    <input id="plan-anote" class="field" maxlength="${MAX_NOTE}" placeholder="Scales and one song" autocomplete="off" value="${esc(a.note)}">${err}
    <div class="pair">${a.existing ? '<button class="btn secondary" data-action="planAreaRemove">Clear plan</button>' : ''}
      <button class="btn" data-action="planAreaSave">Save plan</button></div>`;
  return frame(`${a.area} plan`, sheetHead(`${a.area} plan`) + body);
}

/** Today's planned Learn items. A target logs in one tap; Adjust, or no target, opens the form below. '' when none. */
export function plannedToday(state, day) {
  const items = plannedAreasFor(getWeekPlan(), day);
  if (!items.length) return '';
  const rows = items.map((it) => {
    const done = isAreaDone(state.entries, it.area, day);
    const target = it.minutes ? `${it.minutes} min` : 'No target';
    const text = `<span class="lp-t"><b>${esc(it.area)}</b><small>${esc(target)}${it.note ? `. ${esc(it.note)}` : ''}</small></span>`;
    if (done) return `<li class="lp-row done">${text}<span class="lp-done">${TICK}Done</span></li>`;
    const a = esc(it.area);
    const btns = it.minutes
      ? `<button class="btn" data-action="planLog" data-area="${a}" data-min="${it.minutes}">Log ${it.minutes} min</button><button class="btn secondary" data-action="planFill" data-area="${a}" data-min="${it.minutes}">Adjust</button>`
      : `<button class="btn" data-action="planFill" data-area="${a}">Fill in</button>`;
    return `<li class="lp-row">${text}<span class="lp-btns">${btns}</span></li>`;
  }).join('');
  return `<section class="win-section lp"><div class="win-sechead"><h2>Planned today</h2></div><ul class="lp-list">${rows}</ul></section>`;
}

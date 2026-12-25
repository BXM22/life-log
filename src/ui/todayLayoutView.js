// Today layout (F63): a Settings sub-page to reorder and hide the sections of Today, and the sheet that asks before
// a new goal replaces a custom order. Styles: src/styles/expedition-layout.css (.tl-) on top of the shared .st- parts.
//   html:    todayLayoutPage(state) when state.stPage === 'layout'; goalAskSheet(state), '' unless state.goalAsk is a goal id
//   actions: stBack (settingsActions.js); layoutMove | layoutToggle | layoutReset | goalUse | goalKeep | goalAskClose (todayLayoutActions.js)
//   state:   appearance, goalAsk

import { GOALS, SECTION_NAMES, goalOf, layoutFor } from '../logic/goals.js';
import { esc } from './format.js';
import { backButton } from './templateTagsView.js';

const arrow = (dir) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${dir === 'up' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg>`;

const moveButton = (id, dir, disabled) => `<button class="tl-move" data-action="layoutMove" data-section="${id}" data-dir="${dir}" aria-label="${esc(`Move ${SECTION_NAMES[id]} ${dir}`)}"${disabled ? ' disabled' : ''}>${arrow(dir)}</button>`;

function row(id, i, order, hidden) {
  const on = !hidden.includes(id);
  return `<li class="tl-row${on ? '' : ' is-off'}" data-row="${id}"><span class="tl-name">${esc(SECTION_NAMES[id])}</span>
      ${moveButton(id, 'up', i === 0)}${moveButton(id, 'down', i === order.length - 1)}
      <label class="tl-show"><input type="checkbox" role="switch" class="st-switch" data-action="layoutToggle" data-section="${id}" aria-label="${esc(`Show ${SECTION_NAMES[id]}`)}"${on ? ' checked' : ''}></label></li>`;
}

export function todayLayoutPage(state) {
  const { order, hidden } = layoutFor(state.appearance);
  const goal = GOALS[goalOf(state.appearance)].label;
  return `<div class="st-page tl-page"><div class="backrow">${backButton('stBack', 'Back to settings')}</div>
    <h2 class="subtitle st-title">Today layout</h2>
    <p class="tl-intro">Today shows these from top to bottom. Turning one off only hides it from Today.</p>
    <ol class="st-card tl-list" aria-label="Sections of Today">${order.map((id, i) => row(id, i, order, hidden)).join('')}</ol>
    <p class="st-note">Sync appears only when something is waiting to export. Today's work needs Dropbox. A running workout or practice timer always shows.</p>
    ${state.appearance?.layout ? `<button class="btn secondary tl-reset" data-action="layoutReset">Reset to ${esc(goal)} layout</button>` : ''}</div>`;
}

export function goalAskSheet(state) {
  const goal = Object.hasOwn(GOALS, state.goalAsk ?? '') ? GOALS[state.goalAsk].label : '';
  if (!goal) return '';
  return `<div class="st-scrim" data-action="goalAskClose" aria-hidden="true"></div>
    <div class="st-sheet tl-ask" role="dialog" aria-modal="true" aria-labelledby="tl-ask-title" aria-describedby="tl-ask-text">
      <div class="st-grab" aria-hidden="true"></div>
      <h2 class="st-sheet-title" id="tl-ask-title">Use the ${esc(goal)} layout?</h2>
      <p class="st-note" id="tl-ask-text">Your custom order will be replaced.</p>
      <button class="btn st-primary" data-action="goalUse">Use ${esc(goal)} layout</button>
      <button class="btn secondary st-cancel" data-action="goalKeep">Keep my layout</button>
    </div>`;
}

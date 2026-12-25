// First run page (F64). Replaces the whole app while state.firstRun is set. Styles: src/styles/expedition-firstrun.css (.fr-).
//   html:    firstRunView(state)
//   actions: frGoal | frNext | frBack | frSkip | frDone (firstRunActions.js), setPalette (settingsActions.js), setTheme (app.js)
//   state:   firstRun (null | { step: 1 | 2 | 3 }), appearance, theme

import { GOAL_IDS } from '../logic/appearance.js';
import { FIRST_RUN_STEPS } from '../logic/firstRun.js';
import { backButton, esc } from './format.js';
import { appearanceOf, GOAL_LABEL, lookPicker, modeControl, radioAttrs } from './settingsView.js';

const GOAL_TEXT = {
  balanced: 'A bit of everything',
  fitness: 'Workouts, weight and protein first',
  learning: 'Practice and study time first',
  habits: 'Daily checklist and streaks first',
};

const goalStep = (state) => ({
  title: 'What is this for?',
  lede: 'Pick what Today should put first.',
  body: `<div class="fr-goals" role="radiogroup" aria-label="What is this for?">${GOAL_IDS.map((id) =>
    `<button class="fr-goal" ${radioAttrs('frGoal', id, id === appearanceOf(state).goal)}><span class="fr-goal-text"><b>${esc(GOAL_LABEL[id])}</b><small>${esc(GOAL_TEXT[id])}</small></span><i aria-hidden="true"></i></button>`).join('')}</div>`,
  next: ['frNext', 'Next'],
});

const lookStep = (state) => ({
  title: 'Pick a look',
  lede: 'This page changes as you tap.',
  body: `<div class="fr-look"><div class="fr-board">${lookPicker(state)}</div>
    <div class="fr-mode">${modeControl(state)}<p>Match phone follows your phone. Dawn is lighter, Night is darker.</p></div></div>`,
  next: ['frNext', 'Next'],
});

const doneStep = () => ({
  title: 'You are set',
  lede: 'You can change all of this any time in Settings, under Appearance.',
  body: '',
  next: ['frDone', 'Start'],
});

const STEPS = [goalStep, lookStep, doneStep];

export function firstRunView(state) {
  const step = Math.min(FIRST_RUN_STEPS, Math.max(1, state.firstRun?.step || 1));
  const { title, lede, body, next } = STEPS[step - 1](state);
  const marks = STEPS.map((_, i) => `<i${i < step ? ' class="on"' : ''}></i>`).join('');
  return `<section class="fr-page" data-step="${step}" aria-labelledby="fr-title">
    <div class="fr-bar">${step > 1 ? backButton('frBack', 'Back') : '<span></span>'}
      ${step < FIRST_RUN_STEPS ? '<button class="fr-skip" data-action="frSkip">Skip</button>' : ''}</div>
    <div class="fr-progress"><span class="fr-marks" aria-hidden="true">${marks}</span><span>Step ${step} of ${FIRST_RUN_STEPS}</span></div>
    <h1 id="fr-title" tabindex="-1">${esc(title)}</h1>
    <p class="fr-lede">${esc(lede)}</p>
    ${body}
    <button class="btn fr-next" data-action="${next[0]}">${next[1]}</button>
  </section>`;
}

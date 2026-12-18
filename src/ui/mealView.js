// Meals section of the Log window (F68): progress, today's meals and the add form.
//   html:    mealPanel(state, day)
//   state:   mealType (Breakfast|Lunch|Dinner|Snack, default by time of day), mealDraft
//   actions: logMeal, pickMeal (see mealActions.js). A hidden #meal-type carries the pick.

import { MEAL_TYPES, PROTEIN_TARGET, defaultMealType, dayProtein, liveEntries } from '../logic/entries.js';
import { esc } from './format.js';
import { winSection, chipRow } from './winParts.js';

export function mealPanel(state, day) {
  const draft = state.mealDraft || { name: '', protein: '' }; // kept when a save is refused
  const pick = state.mealType || (MEAL_TYPES.includes(draft.mealType) ? draft.mealType : defaultMealType(new Date().getHours()));
  const meals = liveEntries(state.entries)
    .filter((e) => e.type === 'meal' && e.date === day)
    .sort((a, b) => a.updatedAt - b.updatedAt);
  const BOWL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16a8 8 0 0 1-16 0zM9 8c0-1.500 1.500-1.500 1.500-3M13 8c0-1.500 1.500-1.500 1.500-3"/></svg>';
  const rows = meals.length ? `<div class="win-meals">${meals.map((m) => `<div class="win-row win-meal"><span class="win-meal-ico">${BOWL}</span><span class="win-meal-txt"><span class="win-meal-name">${esc(m.data.name)}</span><span class="win-meal-type">${esc(m.data.mealType)}</span></span>${m.data.protein_g != null ? `<span class="win-meal-g">${esc(m.data.protein_g)} g</span>` : ''}</div>`).join('')}</div>` : '';
  const got = dayProtein(state.entries, day);
  const chips = chipRow(MEAL_TYPES.map((t) => ({ label: t, selected: t === pick, action: 'pickMeal', data: { meal: t } })), { label: 'Meal type' });
  const body = `<progress class="win-log-bar" value="${Math.min(got, PROTEIN_TARGET)}" max="${PROTEIN_TARGET}" aria-label="Protein today"></progress>
    <p class="win-log-togo">${got >= PROTEIN_TARGET ? 'Target reached' : `${PROTEIN_TARGET - got} g to go`}</p>
    ${rows || '<p class="note">No meals logged yet today.</p>'}
    <hr class="win-log-rule">
    <h3 class="win-log-sub">Add a meal</h3>
    <input type="hidden" id="meal-type" value="${esc(pick)}">
    ${chips}
    <div class="win-field"><label for="meal-name">Meal</label>
      <input id="meal-name" class="field" maxlength="60" placeholder="Chicken bowl" autocomplete="off" value="${esc(draft.name)}"></div>
    <div class="win-field"><label for="meal-protein">Protein, g</label>
      <input id="meal-protein" class="field" type="number" inputmode="numeric" step="1" placeholder="40" value="${esc(draft.protein)}"></div>
    <button class="btn win-log-primary" data-action="logMeal">Save meal</button>`;
  return winSection({ title: 'Meals', status: `${got} of ${PROTEIN_TARGET} g protein`, body, cls: 'win-mealsec' });
}

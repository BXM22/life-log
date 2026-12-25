// Lighter week views (F45). Rules and numbers come from logic/deload.js.
//   deloadCard(state, day)  the card at the top of the Workout page: the suggestion, the running week, or ''
//   deloadNote(prefill)     one line on the Exercise page that labels a changed starting weight, or ''
// Actions: deloadStart | deloadDismiss | deloadEnd | deloadUndo (workoutExtrasActions.js). Styles: expedition-care.css (.care-*).

import { deloadSuggestion, isActive } from '../logic/deload.js';
import { setText } from '../logic/workout.js';
import { esc } from './format.js';

const dayText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

export function deloadCard(state, day) {
  if (isActive(state.deload, day)) {
    return `<section class="w2-card care-card" aria-labelledby="care-dl"><h2 class="care-title" id="care-dl">Lighter week until ${esc(dayText(state.deload.end))}</h2>
      <p class="care-text">Weights start about 10% lower. Your log, templates and records stay as they are.</p>
      <button class="btn secondary" data-action="deloadEnd">End lighter week</button></section>`;
  }
  const s = deloadSuggestion(state.entries ?? [], day, state.deload);
  if (!s) return '';
  const lifts = s.up === s.total ? `all ${s.total} of your main lifts went up` : `${s.up} of your ${s.total} main lifts went up`;
  return `<section class="w2-card care-card" aria-labelledby="care-dl"><h2 class="care-title" id="care-dl">Want a lighter week?</h2>
    <p class="care-text">You lifted ${s.weeks} weeks in a row and ${lifts}. ${esc(s.lift)} went from ${s.from} to ${s.to} lb estimated 1RM.</p>
    <p class="care-text dim">For 7 days, weights would start about 10% lower. You can end it any time.</p>
    <div class="care-btns"><button class="btn secondary" data-action="deloadDismiss">Not now</button>
      <button class="btn" data-action="deloadStart">Take a lighter week</button></div></section>`;
}

export function deloadNote(pre) {
  if (pre?.mode === 'light') {
    const { base, weight } = pre;
    return `<p class="w2-try care-note"><b>Lighter week</b> ${weight < base.weight ? `Starts at ${esc(weight)} lb instead of ${esc(base.weight)} lb.` : `Stays at ${esc(weight)} lb, already too light to lower.`}</p>`;
  }
  if (pre?.mode === 'after') return `<p class="w2-try care-note"><b>Back to usual</b> Starts from ${esc(setText(pre.base))}, your last set before the lighter week.</p>`;
  return '';
}

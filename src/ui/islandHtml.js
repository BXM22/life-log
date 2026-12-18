// The markup for a live island picture: a canvas (painted by islandCanvas.js after render) plus the same facts as text.
// Decoration only: if drawing fails the CSS background stays, and the text below still says what the picture shows.
import { islandRows } from '../logic/islandLog.js';
import { islandSummary } from '../logic/islandField.js';
import { islandWords } from '../logic/islandText.js';
import { esc } from './format.js';

/** The facts of the picture as one sentence, or '' if it cannot be made. */
export function islandSentence(state, day) {
  try { return islandWords(islandSummary(islandRows(state.entries, state.habits, day))); } catch { return ''; }
}

/** view: 'day' | 'night' | 'aerial' | 'map'. `text: false` leaves the sentence out when the screen already says it. */
export function islandHtml(state, view, day, { text = true, cls = '' } = {}) {
  const words = islandSentence(state, day);
  return `<canvas class="isl ${cls}" data-island="${view}" role="img" aria-label="${esc(`Your last 31 days: ${words}`)}"></canvas>${text && words ? `<p class="isl-words">${esc(words)}</p>` : ''}`;
}

// HISTORY progress views (F39, F40) and the PR banner shown after a working set is logged.
//   prBanner(state)                  banner html (Workout tab only); state.pr comes from logic/progress.js prCheck
//   heatmapCard(state, today)        Last 5 weeks heatmap, five shades, with a legend
//   habitsPage(state, today)         the Habits page (state.histWin === 'habits'): Streaks list + heatmap
//   progressPanels(state, today)     older name kept: the heatmap card alone (the goal projection lives on the Weight page)
// Styles: src/styles/w3-history.css (.hv-*).

import { habitHeatmap } from '../logic/progress.js';
import { esc } from './format.js';
import { pageHead } from './historyWindows.js';
import { streaksPanel } from './weekPanel.js';
import { restTokensPanel } from './restTokensView.js';
import { islandHtml, islandSentence } from './islandHtml.js';
import { islandRows } from '../logic/islandLog.js';
import { islandSummary } from '../logic/islandField.js';
import { addDays } from '../logic/dates.js';

const LEVEL_WORD = ['none', 'some', 'half', 'most', 'all'];
const UNIT = { '1RM': 'est. 1RM', sec: 'sec', reps: 'reps' };
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function prBanner(state) {
  const p = state.pr;
  if (!p || state.tab !== 'workout') return '';
  return `<button class="prbanner" data-action="dismissPR" role="status">NEW PR &middot; ${esc(p.exercise)} ${p.unit === '1RM' && p.text ? `${esc(p.text)} <small>est. 1RM ${esc(p.value)}, was ${esc(p.previous)}</small>` : `${esc(p.value)} ${esc(UNIT[p.unit] || p.unit)} <small>was ${esc(p.previous)}</small>`}</button>`;
}

const shortDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function heatmapCard(state, today) {
  const habits = state.habits ?? [];
  if (!habits.length) return '<section class="hv-card"><h3 class="hv-sec">Last 5 weeks</h3><p class="hv-empty"><b>No habits yet</b>Add one on the Today tab to fill this in.</p></section>';
  const weeks = habitHeatmap(state.entries, habits, today);
  const head = `<div class="hv-hm hv-hmhead" aria-hidden="true">${LETTERS.map((l) => `<span>${l}</span>`).join('')}</div>`;
  const rows = weeks.map((wk) => `<div class="hv-hm">${wk.map((c) => `<span class="hv-hmc l${c.level}${c.future ? ' future' : ''}${c.date === today ? ' is-today' : ''}" role="img" aria-label="${esc(shortDate(c.date))}: ${c.future ? 'upcoming' : `${c.done} of ${c.total} habits, ${LEVEL_WORD[c.level]}`}"></span>`).join('')}</div>`).join('');
  const past = weeks.flat().filter((c) => !c.future);
  const full = past.filter((c) => c.level === 4).length;
  const legend = `<div class="hv-legend" aria-hidden="true"><span>None</span>${[0, 1, 2, 3, 4].map((l) => `<i class="hv-hmc l${l}"></i>`).join('')}<span>All</span></div>`;
  return `<section class="hv-card" aria-label="Habits, last 5 weeks"><h3 class="hv-sec">Last 5 weeks<span class="hv-count" aria-label="${full} days with every habit done">${full} full</span></h3>
    ${head}${rows}${legend}
    <p class="hv-proj-note">${full} of the last ${past.length} days had every habit done.</p></section>`;
}

export const progressPanels = (state, today) => heatmapCard(state, today);

/** Habit names sit at the left of the map, one per row, and dates run below. Rows follow the island's own spacing (habitX in islandField.js). */
export function habitMap(state, today) {
  const habits = state.habits ?? [];
  if (!habits.length) return '';
  const n = habits.length;
  const words = islandSentence(state, today);
  let sum = { land: 0, water: 0 };
  try { sum = islandSummary(islandRows(state.entries, habits, today)); } catch { /* the header just shows zeros */ }
  const names = habits.map((h, i) => `<span style="top:${((n < 2 ? 0.5 : 0.5 + (i / (n - 1) - 0.5) * (7.1 / 10.4)) * 100).toFixed(1)}%">${esc(h.name)}</span>`).join('');
  const dates = [0, 7, 14, 21, 28].map((k) => `<span style="left:${(((k + 1.1) / 32.2) * 100).toFixed(1)}%">${esc(shortDate(addDays(today, k - 30)))}</span>`).join('');
  return `<section class="hv-card hv-mapcard" aria-label="Habit map, last 31 days">
    <div class="hv-maphead"><b>${sum.land} day${sum.land === 1 ? '' : 's'} on land</b><span>${sum.water} under water</span></div>
    <div class="hv-mapbox"><div class="hv-mapnames" aria-hidden="true">${names}</div>${islandHtml(state, 'map', today, { cls: 'hv-map', text: false })}</div>
    <div class="hv-mapdates" aria-hidden="true">${dates}</div>${words ? `<p class="isl-words">${esc(words)}</p>` : ''}</section>`;
}

export function habitsPage(state, today) {
  const sky = state.habits?.length ? `<div class="hv-aerial">${islandHtml(state, 'aerial', today, { text: false })}</div>` : '';
  return `<div class="hv-page hv-habits">${sky}${pageHead('Habits', null, 'Days you log become islands')}${habitMap(state, today)}${streaksPanel(state, today)}${restTokensPanel(state, today)}<div class="hv-gap"></div>${heatmapCard(state, today)}</div>`;
}

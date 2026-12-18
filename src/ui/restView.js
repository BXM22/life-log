// Rest timer for the WORKOUT tab, laid out like the Forma "Rest timer" screen.
//   restRow(state):  the peach "Rest timer, Open" row on Workout
//   restPage(state): the full rest timer page (back, progress ring, presets, custom wheel, auto-start, stop/start)
//   after render:    positionWheels(state) puts each wheel on the saved value
//   actions:         restOpen | restClose | restPreset (data-s) | restStart | restStop | restAuto, see restActions.js

import { PRESETS, WHEEL_MINUTES, WHEEL_SECONDS, fmt, remaining, toWheel } from '../logic/rest.js';
import { logicalDate } from '../logic/dates.js';
import { nextSetInfo } from '../logic/restNext.js';
import { esc, backButton } from './format.js';
import { islandHtml } from './islandHtml.js';

export const ITEM = 40; // px height of one wheel row; keep in sync with .wheel i in main.css
export const RING = 615.8; // circumference of the progress ring (r = 98)

const wheel = (id, values, text, label) =>
  `<div class="wheel" id="${id}" role="listbox" tabindex="0" aria-label="${label}"><b></b>${values.map((v) => `<i role="option">${text(v)}</i>`).join('')}<b></b></div>`;

const timeLeft = (r) => (r.endAt != null ? remaining(r.endAt, Date.now()) : r.seconds);

/** Ring offset: the arc grows with the time used, so it is empty before the timer starts. */
export const ringOffset = (r) => {
  if (r.endAt == null || !r.total) return RING;
  return Math.round(RING * Math.min(1, Math.max(0, remaining(r.endAt, Date.now()) / r.total)) * 10) / 10;
};

/** Moon on its arc: rises left, peaks at half time, sets right. p is the share of the rest already used (0 before it starts). */
export const moonPos = (r) => {
  const p = 1 - ringOffset(r) / RING;
  return { left: `${(24 + 62 * p).toFixed(1)}%`, top: `${(118 - 86 * Math.sin(Math.PI * p)).toFixed(1)}px` };
};

export function restRow(state) {
  return `<button class="rest-row" data-action="restOpen" aria-label="Open the rest timer">
    <span class="rest-row-text"><span class="rest-row-label">Rest timer</span><span class="rest-row-time" id="rest-row-time">${fmt(timeLeft(state.rest))}</span></span>
    <span class="rest-row-open">Open</span>
  </button>`;
}

/** Fixed rest pill for Today and Exercise (workout v2). The time keeps id rest-row-time so the timer painter updates it. */
export function restBar(state) {
  const running = state.rest.endAt != null; // a small pill: peach when idle, dark while counting down
  return `<button class="w2-restbar${running ? ' run' : ''}" data-action="restOpen" aria-label="Open the rest timer">
    <span class="w2-restbar-text"><span class="w2-restbar-label">Rest</span><span class="w2-restbar-time" id="rest-row-time">${fmt(timeLeft(state.rest))}</span></span>  </button>`;
}

/** The same timer as a chip inside the Exercise page's logging card (the floating pill would sit on the set buttons there). */
export function restChip(state) {
  const running = state.rest.endAt != null;
  return `<button class="w2-restchip${running ? ' run' : ''}" data-action="restOpen" aria-label="Open the rest timer">
    <span class="w2-restbar-label">Rest</span><span class="w2-restbar-time" id="rest-row-time">${fmt(timeLeft(state.rest))}</span></button>`;
}

/** Next card: what set comes next for the open exercise. Empty when no exercise is open. */
function nextCard(state) {
  let n = null;
  try { n = nextSetInfo(state, logicalDate(Date.now(), state.dayStartHour)); } catch { n = null; }
  if (!n) return '';
  const what = n.total == null ? `Set ${n.setNumber}` : n.extra ? `Extra set ${n.setNumber}` : `Set ${n.setNumber} of ${n.total}`;
  return `<section class="w2-restnext"><div class="w2-restnext-text"><p class="w2-restnext-label">Next</p><p class="w2-restnext-name">${esc(n.name)}</p><p class="w2-restnext-set">${what}</p></div><button class="btn w2-restnext-back" data-action="restClose">Back to log</button></section>`;
}

export function restPage(state) {
  const r = state.rest;
  const running = r.endAt != null;
  const left = timeLeft(r);
  const chips = PRESETS.map((s) => `<button class="rest-chip" data-action="restPreset" data-s="${s}" ${(running ? r.total : r.seconds) === s ? 'aria-pressed="true"' : ''}>${fmt(s)}</button>`).join('');
  return `<section class="restpage w2-restpage" id="rest">
    <div class="rest-sky" aria-hidden="false">${islandHtml(state, 'night', logicalDate(Date.now(), state.dayStartHour), { text: false })}<i class="rest-moon" id="rest-moon" style="left:${moonPos(r).left};top:${moonPos(r).top}"></i></div>
    <div class="rest-head">
      ${backButton('restClose', 'Back to workout')}
      <h1>Rest timer</h1>
      <span class="rest-spacer"></span>
    </div>
    <div class="rest-ring">
      <svg width="220" height="220" viewBox="0 0 220 220" role="img" aria-label="${fmt(left)} left">
        <circle cx="110" cy="110" r="98" fill="none" stroke="var(--shade)" stroke-width="14"/>
        <circle id="rest-ring" cx="110" cy="110" r="98" fill="none" stroke="var(--ink)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${RING}" stroke-dashoffset="${ringOffset(r)}" transform="rotate(-90 110 110)"/>
      </svg>
      <div class="rest-ring-text"><span class="rest-time" id="rest-time" aria-live="off">${fmt(left)}</span><span class="rest-sub" id="rest-sub">${running && r.total ? `of ${fmt(r.total)}` : 'ready'}</span></div>
    </div>
    ${nextCard(state)}
    <div class="rest-chips">${chips}</div>
    <p class="rest-label">Custom time</p>
    <div class="wheels">
      ${wheel('wh-min', WHEEL_MINUTES, (v) => v, 'Minutes')}<span class="colon" aria-hidden="true">:</span>${wheel('wh-sec', WHEEL_SECONDS, (v) => String(v).padStart(2, '0'), 'Seconds')}
    </div>
    <label class="check rest-auto"><input type="checkbox" data-action="restAuto" ${r.auto ? 'checked' : ''}><span>Start after each set</span></label>
    ${running
    ? '<button class="rest-go stop" data-action="restStop">Stop rest</button>'
    : '<button class="rest-go" data-action="restStart">Start rest</button>'}
  </section>`;
}

/** Scroll each wheel to the saved length. Call after every render. */
export function positionWheels(state) {
  const { minIndex, secIndex } = toWheel(state.rest.seconds);
  const m = document.getElementById('wh-min');
  const s = document.getElementById('wh-sec');
  if (m) m.scrollTop = minIndex * ITEM;
  if (s) s.scrollTop = secIndex * ITEM;
}

// Actions for goals and the Today layout page (F63). app.js spreads these into its action table.
//   setGoal (el.value) | goalUse | goalKeep | goalAskClose | layoutMove (data-section, data-dir) | layoutToggle (data-section, checkbox)
//   layoutReset | layoutUndo (toast)
// state: appearance ({ palette, goal, layout, onboarded }, see logic/appearance.js), goalAsk (null or the goal waiting for an answer)

import { GOAL_IDS, SECTION_IDS, normalizeAppearance, saveAppearance } from '../logic/appearance.js';
import { GOALS, goalOf, layoutFor, customLayout } from '../logic/goals.js';

const SAVE_FAIL = 'Could not save this to your phone. It will reset when you close the app.';
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
const rowEl = (id) => document.querySelector(`.tl-row[data-row="${id}"]`);

/**
 * render() rebuilds the page after an action, so the pressed control has to get focus back afterwards.
 * At the end of the list the pressed arrow is disabled, and the other arrow of the same row takes over.
 * The two rows that traded places slide there, so it is clear what moved.
 */
function afterRender(section, control, rows = []) {
  if (typeof document === 'undefined') return;
  const before = rows.map((id) => [id, rowEl(id)?.getBoundingClientRect().top]);
  setTimeout(() => {
    const row = rowEl(section);
    if (!row) return;
    (row.querySelector(`${control}:not(:disabled)`) || row.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
    if (calm()) return;
    for (const [id, top] of before) {
      const el = rowEl(id);
      const dy = top == null || !el ? 0 : top - el.getBoundingClientRect().top;
      if (dy) el.animate?.([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    }
  }, 0);
}

export function createTodayLayoutActions({ state }) {
  const current = () => normalizeAppearance(state.appearance);
  /** Update what is on screen, then store it. Returns false (and says so) when the phone refused. */
  function apply(change) {
    state.appearance = normalizeAppearance({ ...current(), ...change });
    let ok = false;
    try { ok = saveAppearance(localStorage, state.appearance); } catch { /* storage blocked */ }
    state.msg = ok ? '' : SAVE_FAIL;
    return ok;
  }
  const setLayout = (order, hidden) => apply({ layout: customLayout(goalOf(state.appearance), order, hidden) });

  return {
    setGoal: (el) => {
      const goal = el.value;
      if (!GOAL_IDS.includes(goal) || goal === goalOf(state.appearance)) return;
      if (current().layout) state.goalAsk = goal; // the custom order would be lost: ask first
      else apply({ goal });
    },
    goalUse: () => {
      const goal = state.goalAsk;
      state.goalAsk = null;
      if (GOAL_IDS.includes(goal)) apply({ goal, layout: null });
    },
    // The goal still changes what leads Today and what Quick add opens on.
    goalKeep: () => {
      const goal = state.goalAsk;
      state.goalAsk = null;
      const { order, hidden } = layoutFor(state.appearance);
      if (GOAL_IDS.includes(goal)) apply({ goal, layout: customLayout(goal, order, hidden) });
    },
    goalAskClose: () => { state.goalAsk = null; },

    layoutMove: (el) => {
      const { section, dir } = el.dataset;
      const { order, hidden } = layoutFor(state.appearance);
      const i = order.indexOf(section);
      const j = dir === 'up' ? i - 1 : dir === 'down' ? i + 1 : -1;
      if (i < 0 || j < 0 || j >= order.length) return;
      const other = order[j];
      [order[i], order[j]] = [other, section];
      afterRender(section, `[data-dir="${dir}"]`, [section, other]);
      setLayout(order, hidden);
    },
    layoutToggle: (el) => {
      const { section } = el.dataset;
      if (!SECTION_IDS.includes(section)) return;
      const { order, hidden } = layoutFor(state.appearance);
      const rest = hidden.filter((id) => id !== section);
      afterRender(section, 'input');
      setLayout(order, el.checked ? rest : [...rest, section]);
    },
    layoutReset: () => {
      const prev = current().layout;
      if (!prev) return;
      if (!apply({ layout: null })) return;
      const msg = `Reset to the ${GOALS[goalOf(state.appearance)].label} layout.`;
      state.msg = msg;
      state.undo = { msg, action: 'layoutUndo', prev };
    },
    layoutUndo: () => {
      const prev = state.undo?.prev;
      state.undo = null;
      if (prev && apply({ layout: prev })) state.msg = 'Undone.';
    },
  };
}

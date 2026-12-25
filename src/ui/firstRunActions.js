// First run actions (F64). app.js spreads these into its action table: frGoal | frNext | frBack | frSkip | frDone.
// Choices save as they are made; Skip puts the goal, palette and mode back to the defaults.
// state fields: firstRun (null | { step: 1 | 2 | 3 }), appearance, theme

import { GOAL_IDS, normalizeAppearance, saveAppearance } from '../logic/appearance.js';
import { FIRST_RUN_STEPS } from '../logic/firstRun.js';

const store = () => { try { return localStorage; } catch { return null; } };

export function createFirstRunActions({ state, syncTheme = () => {}, persistSettings = () => {} }) {
  const save = (change) => {
    state.appearance = { ...normalizeAppearance(state.appearance), ...change };
    const s = store();
    if (s) saveAppearance(s, state.appearance);
  };
  const top = () => { try { window.scrollTo(0, 0); } catch { /* not in a browser */ } };
  const go = (by) => {
    if (!state.firstRun) return;
    state.firstRun = { step: Math.min(FIRST_RUN_STEPS, Math.max(1, state.firstRun.step + by)) };
    top();
    // After the re-render, focus lands on the new step's title so a screen reader reads it.
    if (typeof document !== 'undefined') setTimeout(() => document.getElementById('fr-title')?.focus({ preventScroll: true }), 0);
  };
  const finish = () => { state.firstRun = null; top(); };
  return {
    frGoal: (el) => { if (GOAL_IDS.includes(el.value)) save({ goal: el.value }); },
    frNext: () => go(1),
    frBack: () => go(-1),
    frSkip: () => {
      save({ ...normalizeAppearance(null), onboarded: true });
      state.theme = 'system';
      persistSettings();
      syncTheme();
      finish();
    },
    frDone: () => { save({ onboarded: true }); finish(); },
  };
}
